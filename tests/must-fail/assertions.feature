@must-fail
Feature: Assertions that must fail
  Each scenario asserts what the test app is not, at its last step. Its description gives the message the step must
  fail with ("Fails with: ..."); tests/check-must-fail.js runs them and checks each one fails there, with a hint.

  Scenario: A session that is not there
    Fails with: The browser is still signed in, as "user".
    Given I am a logged in user with the "user" user
    Then I should not be logged in

  Scenario: The session of another account
    Fails with: The session is not the "user2" user's: it is "user".
    Given I am a logged in user with the "user" user
    Then I should be logged in as "user2"

  @js-off
  Scenario: A refusal with another message
    Fails with: The sign-in was not refused with "Account suspended"
    Given I am not logged in
    When I log in as "user" with the password "not-the-right-one"
    Then the login should be refused with "Account suspended"

  Scenario: Sign-up is not closed
    Fails with: The sign-up page is open, not closed
    Then the sign-up page should be closed

  Scenario: A note the timeline does not show
    Fails with: No note on the page holds "Holiday plans".
    Given I am a logged in user with the "user" user
    And I go to the timeline
    Then I should see the note "Holiday plans"

  Scenario: A note that is there
    Fails with: A note on the page holds "Weekly plan", which should not be seen.
    Given I am a logged in user with the "user" user
    And I go to the timeline
    Then I should not see the note "Weekly plan"

  Scenario: Another number of notes
    Fails with: The page shows 3 notes, not 5.
    Given I am a logged in user with the "user" user
    And I go to the timeline
    Then I should see 5 notes

  Scenario: A tag the note does not have
    Fails with: The note "Weekly plan" shows no tag "#holiday"
    Given I am a logged in user with the "user" user
    And I go to the timeline
    Then the note "Weekly plan" should show the tag "#holiday"

  Scenario: A shape the note does not have
    Fails with: The note "Weekly plan" shows "Review" in no bold text
    Given I am a logged in user with the "user" user
    And I go to the timeline
    Then the note "Weekly plan" should show "Review" as bold

  Scenario: Another visibility
    Fails with: The note "Gift ideas" is visible to "Only me", not "Everyone".
    Given I am a logged in user with the "user" user
    And I go to the timeline
    Then the note "Gift ideas" should be visible to "Everyone"

  Scenario: A note that is not pinned
    Fails with: The note "Weekly plan" is not pinned.
    Given I am a logged in user with the "user" user
    And I go to the timeline
    Then the note "Weekly plan" should be pinned

  Scenario: A note that is not in the archive
    Fails with: The archive holds no note "Weekly plan".
    Given I am a logged in user with the "user" user
    Then the note "Weekly plan" should be in the archive

  Scenario: A tag count that is not so
    Fails with: The sidebar lists "#books" with 1 notes, not 3.
    Given I am a logged in user with the "user" user
    And I go to the timeline
    Then the tag "#books" should be listed with 3 notes

  Scenario: A private note of another account
    Fails with: No note on the page holds "Gift ideas".
    Given I am a logged in user with the "user2" user
    When I go to the notes of "user"
    Then I should see the note "Gift ideas"

  Scenario: A comment the note does not have
    Fails with: The note "Weekly plan" has no comment "agreed"
    Given I am a logged in user with the "user2" user
    When I go to the notes of "user"
    Then the note "Weekly plan" should have the comment "agreed"

  Scenario: A reaction the note does not have
    Fails with: The note "Weekly plan" has no reaction "thumbs up"
    Given I am a logged in user with the "user2" user
    When I go to the notes of "user"
    Then the note "Weekly plan" should have the reaction "thumbs up"

  Scenario: A section an account does not have
    Fails with: The settings do not offer the section "Member".
    Given I am a logged in user with the "user" user
    Then the settings should offer the section "Member"

  Scenario: A member with another role
    Fails with: The member list shows "@user" as
    Given I am a logged in user with the "administrator" user
    When I go to the settings section "Member"
    Then the member "user" should be listed as "Admin"

  Scenario: A switch that is not on
    Fails with: "Allow public access" is off in the system settings, not on.
    Given I am a logged in user with the "administrator" user
    When I go to the settings section "System"
    Then "Allow public access" should be on in the system settings

  Scenario: A nickname the account does not have
    Fails with: The account shows the nickname
    Given I am a logged in user with the "user" user
    Then my nickname should be "Somebody Else"

  Scenario: A default visibility the composer does not start with
    Fails with: A new note starts as "Only me", not "Everyone".
    Given I am a logged in user with the "user" user
    And I go to the timeline
    Then a new note should start as "Everyone"
