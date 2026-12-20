#!/usr/bin/env bash
# Builds the app the suite runs against, in a DDEV project of type generic:
# the official release binary of the notes app (checked against the release's
# checksums), served as a daemon of the web container at
# https://<PROJECT_NAME>.ddev.site, with its data in SQLite (data/), and the
# accounts below with a few made-up notes each (site/bin/site.mjs, through the
# app's own REST API).
#
# Settings (environment variables, all optional):
#   PROJECT_NAME      the DDEV project name                          (default memossteps)
#   SITE_DIR          the project folder                             (default a new temporary folder)
#   MEMOS_VERSION     the release of the app                         (default 26.11.3)
#   ACCOUNT_PASSWORD  the password of the accounts below             (default dD.123123ddd)
#   MEMORY_LIMIT      the memory cap of the web container            (default 1g)
#   START_LOCK        a lock file held (flock) while the project starts, on a machine where other
#                     builds start projects too                    (default none)
#   ACCOUNTS_ONLY     1: build nothing; write the accounts below (and their notes) again
#   REMOVE_ACCOUNTS   1: build nothing; remove the accounts below (the first administrator stays)
#   COUNTS_ONLY       1: build nothing; print what the app holds (accounts, notes, settings), to compare runs
#   TIDY_ONLY         1: build nothing; remove what a stopped run may leave ("Webship test ...")
#
# The accounts are configuration: this script writes them (site/bin/site.mjs
# reads a file only its owner may read, and deletes it) and cucumber.js names
# them; the features never create or delete accounts.
#   administrator  the instance's first account, an Admin: the members and the
#                  instance's settings
#   user, user2    Users: two, so a scenario shows what one may read of the
#                  other's notes
#
# Nothing is installed that the app does not bring: no hosted service and no
# account at any vendor.
set -euo pipefail

PROJECT_NAME="${PROJECT_NAME:-memossteps}"
MEMOS_VERSION="${MEMOS_VERSION:-26.11.3}"
ACCOUNT_PASSWORD="${ACCOUNT_PASSWORD:-dD.123123ddd}"
MEMORY_LIMIT="${MEMORY_LIMIT:-1g}"
REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SITE_DIR="${SITE_DIR:-$(mktemp -d)}"
SITE_URL="https://${PROJECT_NAME}.ddev.site"
ACCOUNTS='[{"handle":"administrator","name":"Administrator","role":"ADMIN"},{"handle":"user","name":"User","role":"USER"},{"handle":"user2","name":"User Two","role":"USER"}]'

mkdir -p "$SITE_DIR"
SITE_DIR="$(cd "$SITE_DIR" && pwd)"
cd "$SITE_DIR"

# A command in the web container, with stdin closed (an open stdin pipe keeps
# some tools waiting for input).
in_web() {
  ddev exec "$1" </dev/null
}

# Wait until the app answers on its own port in the web container.
wait_for_app() {
  local attempt
  for attempt in $(seq 1 90); do
    if ddev exec "curl -fsS -o /dev/null http://127.0.0.1:5230/api/instance/profile" </dev/null >/dev/null 2>&1; then
      return 0
    fi
    sleep 2
  done
  echo "The app did not answer; the last lines of the web container:" >&2
  ddev logs -s web --tail 40 </dev/null >&2 || true
  return 1
}

# A file only its owner reads, with the password and the accounts, which
# site/bin/site.mjs reads and deletes.
site_command() {
  local command="$1" sub="${2:-}"
  (umask 077; printf '{"password":%s,"accounts":%s}\n' "$(printf '%s' "$ACCOUNT_PASSWORD" | python3 -c 'import json,sys; print(json.dumps(sys.stdin.read()))')" "$ACCOUNTS" > .ddev/notes-accounts.json)
  if [ -n "$sub" ]; then
    in_web "cd /var/www/html && node --no-warnings bin/site.mjs $command $sub .ddev/notes-accounts.json" || { rm -f .ddev/notes-accounts.json; return 1; }
  else
    in_web "cd /var/www/html && node --no-warnings bin/site.mjs $command .ddev/notes-accounts.json" || { rm -f .ddev/notes-accounts.json; return 1; }
  fi
  rm -f .ddev/notes-accounts.json
}

if [ "${ACCOUNTS_ONLY:-}" = "1" ]; then
  site_command accounts add
  exit 0
fi
if [ "${REMOVE_ACCOUNTS:-}" = "1" ]; then
  site_command accounts remove
  exit 0
fi
if [ "${COUNTS_ONLY:-}" = "1" ]; then
  site_command counts
  exit 0
fi
if [ "${TIDY_ONLY:-}" = "1" ]; then
  site_command tidy
  exit 0
fi

# A project of this name somewhere else is somebody else's: never touch it.
if ddev describe "$PROJECT_NAME" -j </dev/null >/dev/null 2>&1; then
  EXISTING="$(ddev describe "$PROJECT_NAME" -j </dev/null 2>/dev/null | python3 -c "import json,sys; print(json.load(sys.stdin)['raw']['approot'])" || true)"
  if [ -n "$EXISTING" ] && [ "$EXISTING" != "$SITE_DIR" ]; then
    echo "A DDEV project named $PROJECT_NAME already lives at $EXISTING. Choose another PROJECT_NAME, or delete that project first." >&2
    exit 1
  fi
fi

# A generic project with no database container (the app keeps its data in a
# SQLite file of its own): the web container runs no web server of its own;
# the router sends ports 80 and 443 of the project's address to the app on
# port 5230. Node.js 24 runs the site script.
ddev config --project-type=generic --webserver-type=generic --docroot="" --project-name="$PROJECT_NAME" \
  --nodejs-version=24 --omit-containers=db </dev/null

cat > .ddev/memos-serve.sh <<'SERVE'
#!/usr/bin/env bash
# Serves the app on port 5230, with its data in data/. It waits for the binary
# rather than fail.
cd /var/www/html && [ -x bin/memos ] || { sleep 5; exit 1; }
mkdir -p data
exec bin/memos --addr 0.0.0.0 --port 5230 --data /var/www/html/data --instance-url "https://${DDEV_HOSTNAME%%,*}"
SERVE
chmod +x .ddev/memos-serve.sh
cat > .ddev/config.memos.yaml <<'CONFIG'
# The notes app in this project. The web container serves no files of its own:
# the router sends ports 80 and 443 of the project's address to the app on
# port 5230, which the web container runs as a daemon.
web_extra_exposed_ports:
  - name: memos
    container_port: 5230
    http_port: 80
    https_port: 443
web_extra_daemons:
  - name: memos
    command: "bash /var/www/html/.ddev/memos-serve.sh"
    directory: /var/www/html
CONFIG
# A memory cap, so a build on a shared machine never takes more than its share.
cat > .ddev/docker-compose.memory.yaml <<MEM
services:
  web:
    mem_limit: ${MEMORY_LIMIT}
MEM

rm -rf bin
mkdir -p bin
cp "$REPO_DIR/site/bin/site.mjs" bin/

if [ -n "${START_LOCK:-}" ]; then
  flock -x "$START_LOCK" ddev start -y </dev/null
else
  ddev start -y </dev/null
fi

# The release binary for the container's architecture, checked against the
# release's own checksums.
in_web "set -e; cd /var/www/html/bin; case \"\$(uname -m)\" in x86_64) arch=amd64 ;; aarch64) arch=arm64 ;; *) echo \"No release for \$(uname -m)\" >&2; exit 1 ;; esac; \
  tgz=memos_${MEMOS_VERSION}_linux_\${arch}.tar.gz; base=https://github.com/usememos/memos/releases/download/${MEMOS_VERSION}; \
  curl -fsSL -o \"\$tgz\" \"\$base/\$tgz\"; curl -fsSL -o checksums.txt \"\$base/checksums.txt\"; \
  grep \" \$tgz\$\" checksums.txt | sha256sum -c -; tar xzf \"\$tgz\" memos; rm -f \"\$tgz\" checksums.txt; chmod +x memos; ./memos --version"
ddev exec "supervisorctl restart webextradaemons:memos >/dev/null 2>&1; true" </dev/null
wait_for_app
site_command accounts add

if [ -n "${GITHUB_ENV:-}" ]; then
  echo "LAUNCH_URL=$SITE_URL" >> "$GITHUB_ENV"
fi
echo "Built the notes app ${MEMOS_VERSION} at $SITE_URL"
