Feature: Comments, reactions and attachments
  As a signed-in person
  I want to answer a note, react to it and keep files with it
  So that a note can be talked about and carry what it needs

  Scenario: Comment on another account's note
    Given I am a logged in user with the "user2" user
    When I go to the notes of "user"
    And I comment "Webship test agreed" on the note "Weekly plan"
    Then the note "Weekly plan" should have the comment "Webship test agreed"
    And the note "Weekly plan" should have 1 comment

  Scenario: React to a note and take the reaction back
    Given I am a logged in user with the "user2" user
    When I go to the notes of "user"
    And I react with "thumbs up" to the note "Weekly plan"
    Then the note "Weekly plan" should have the reaction "thumbs up" from "user2"
    When I take back my reaction "thumbs up" to the note "Weekly plan"
    Then the note "Weekly plan" should not have the reaction "thumbs up"

  Scenario: A note with an attachment
    Given I am a logged in user with the "user" user
    And I go to the timeline
    When I write the note "Webship test with a file"
    And I attach the file "tests/fixtures/webship-test-note.txt" to the note
    And I save the note
    Then the note "Webship test with a file" should have the attachment "webship-test-note.txt"
    When I go to the attachments
    Then the attachments should list "webship-test-note.txt"
