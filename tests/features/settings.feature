Feature: Account settings, members and the instance's settings
  As a person with an account, or the administrator
  I want to change my own settings, and the administrator the instance's
  So that the app works the way each of us needs

  Scenario: An account changes its nickname
    Given I am a logged in user with the "user" user
    When I change my nickname to "Webship test nickname"
    Then my nickname should be "Webship test nickname"

  @js-off
  Scenario: The password form refuses two passwords that differ
    Given I am a logged in user with the "user" user
    When I try to change my password to "new-password-1" and "new-password-2"
    Then the password change should be refused with "match"

  Scenario: The default visibility of new notes
    Given I am a logged in user with the "user" user
    When I set the default visibility of my notes to "Everyone"
    And I go to the timeline
    Then a new note should start as "Everyone"

  Scenario: An account that is not an administrator has no instance settings
    Given I am a logged in user with the "user" user
    Then the settings should offer the section "Preferences"
    And the settings should not offer the section "Member"
    And the settings should not offer the section "System"

  Scenario: The administrator sees the members
    Given I am a logged in user with the "administrator" user
    When I go to the settings section "Member"
    Then the member "administrator" should be listed as "Admin" and "Active"
    And the member "user" should be listed as "User" and "Active"
    And the member "user2" should be listed as "User"

  @js-off
  Scenario: A new member with a taken username is refused
    Given I am a logged in user with the "administrator" user
    When I go to the settings section "Member"
    And I try to add the member "user" with the password "a-new-password-1"
    Then the new member should be refused with "username is already in use"

  Scenario: The administrator closes sign-up
    Given I am a logged in user with the "administrator" user
    When I turn on "Disallow user registration" in the system settings
    Then "Disallow user registration" should be on in the system settings
    And the sign-up page should be closed
