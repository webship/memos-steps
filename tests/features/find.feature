Feature: Finding notes
  As a signed-in person or a visitor
  I want to search, filter by tag and read what others share
  So that I find a note when I need it

  Scenario: Search the notes
    Given I am a logged in user with the "user" user
    And I go to the timeline
    When I search the notes for "plan"
    Then the notes should be filtered by "plan"
    And I should see the note "Weekly plan"
    And I should not see the note "Reading list"
    When I clear the note filters
    Then I should see the note "Reading list"

  Scenario: Filter the notes by a tag
    Given I am a logged in user with the "user" user
    And I go to the timeline
    Then the tag "#books" should be listed with 1 note
    When I filter the notes by the tag "#books"
    Then the notes should be filtered by "books"
    And I should see the note "Reading list"
    And I should see 1 note

  Scenario: Another account reads what is shared with signed-in users, not what is private
    Given I am a logged in user with the "user2" user
    When I go to the notes of "user"
    Then I should see the note "Weekly plan"
    And I should see the note "Reading list"
    And I should not see the note "Gift ideas"

  Scenario: A visitor reads the public notes when the instance lets visitors in
    Given I am a logged in user with the "administrator" user
    When I turn on "Allow public access" in the system settings
    Then "Allow public access" should be on in the system settings
    Given I am not logged in
    When I go to the public notes
    Then I should see the note "Reading list"
    And I should see the note "Welcome to the team notes"
    And I should not see the note "Weekly plan"
