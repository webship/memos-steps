Feature: Writing notes
  As a signed-in person
  I want to write notes with tags and markdown, and choose who reads them
  So that each thought is kept the way I meant it

  Background:
    Given I am a logged in user with the "user" user
    And I go to the timeline

  Scenario: A note with tags as rich text
    When I write the note "Webship test shopping #groceries #home"
    And I save the note
    Then I should see the note "Webship test shopping"
    And the note "Webship test shopping" should show the tag "#groceries"
    And the note "Webship test shopping" should show the tag "home"
    And the note "Webship test shopping" should be visible to "Only me"

  Scenario: A note in markdown
    When I write the note:
      """
      Webship test markdown #notes
      ## Agenda
      Some **important** words and *quiet* ones
      - [ ] buy milk

      > a quote

      `inline code`
      [a link](https://example.com)
      """
    And I save the note
    Then the note "Webship test markdown" should show "Agenda" as a heading
    And the note "Webship test markdown" should show "important" as bold
    And the note "Webship test markdown" should show "quiet" as italic
    And the note "Webship test markdown" should show "buy milk" as a task
    And the note "Webship test markdown" should show "a quote" as a quote
    And the note "Webship test markdown" should show "inline code" as code
    And the note "Webship test markdown" should show "a link" as a link
    And the note "Webship test markdown" should show the tag "#notes"

  Scenario: Who may read a note
    When I post the note "Webship test for everyone" for "Everyone"
    And I post the note "Webship test for the team" for "Signed-in users"
    Then the note "Webship test for everyone" should be visible to "Everyone"
    And the note "Webship test for the team" should be visible to "Signed-in users"
    When I change the visibility of the note "Webship test for the team" to "Only me"
    Then the note "Webship test for the team" should be visible to "Only me"

  Scenario: An empty note is not saved
    Then an empty note should not be saved
    And a new note should start as "Only me"
