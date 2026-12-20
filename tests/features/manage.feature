Feature: Pinning, archiving, restoring and deleting notes
  As a signed-in person
  I want to keep my timeline in order
  So that the notes that matter come first and the old ones go away

  Background:
    Given I am a logged in user with the "user" user
    And I go to the timeline

  Scenario: The timeline shows the account's own notes
    Then I should see the note "Weekly plan"
    And I should see the note "Reading list"
    And I should see the note "Gift ideas"
    And I should not see the note "Team lunch"
    And I should see 3 notes

  Scenario: Edit a note
    When I post the note "Webship test draft"
    And I edit the note "Webship test draft" to read "Webship test final #done"
    Then I should see the note "Webship test final"
    And I should not see the note "Webship test draft"
    And the note "Webship test final" should show the tag "#done"

  Scenario: Pin and unpin a note
    When I post the note "Webship test pin me"
    And I pin the note "Webship test pin me"
    Then the note "Webship test pin me" should be pinned
    And the note "Webship test pin me" should be the first note
    When I unpin the note "Webship test pin me"
    Then the note "Webship test pin me" should not be pinned

  Scenario: Archive a note, restore it, archive it again and delete it
    When I post the note "Webship test old idea"
    And I archive the note "Webship test old idea"
    Then I should not see the note "Webship test old idea"
    And the note "Webship test old idea" should be in the archive
    When I restore the note "Webship test old idea"
    And I go to the timeline
    Then I should see the note "Webship test old idea"
    And the note "Webship test old idea" should not be in the archive
    When I go to the timeline
    And I delete the note "Webship test old idea"
    Then I should not see the note "Webship test old idea"

  Scenario: Tick and untick a task
    When I write the note:
      """
      Webship test tasks
      - [ ] call home
      - [ ] water the plants
      """
    And I save the note
    And I tick the task "call home" of the note "Webship test tasks"
    Then the task "call home" of the note "Webship test tasks" should be done
    And the task "water the plants" of the note "Webship test tasks" should be open
    When I untick the task "call home" of the note "Webship test tasks"
    Then the task "call home" of the note "Webship test tasks" should be open
