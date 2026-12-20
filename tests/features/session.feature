Feature: Signing in, signing out and signing up
  As a person with an account
  I want to sign in, sign out and see what the sign-up page offers
  So that my notes stay mine

  Scenario: An account signs in with the registry and is the session
    Given I am a logged in user with the "user" user
    Then I should be logged in as "user"

  Scenario: Signing in through the form, then signing out
    Given I am not logged in
    When I log in with the "user2" user
    Then I should be logged in as "user2"
    When I log out
    Then I should not be logged in

  @js-off
  Scenario: A wrong password is refused
    Given I am not logged in
    When I log in as "user" with the password "not-the-right-one"
    Then the login should be refused with "Incorrect username or password"
    And I should not be logged in

  Scenario: The instance has its first administrator
    Then the first administrator should be set up

  @js-off
  Scenario: Signing up with a taken username is refused
    Given I am not logged in
    Then the sign-up page should be open
    When I try to sign up as "user" with the password "a-new-password-1"
    Then the sign-up should be refused with "username is already in use"
