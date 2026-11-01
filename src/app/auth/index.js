import { Redirect } from 'expo-router';

// Signed-out visitors to any protected URL are sent here by Stack.Protected.
export default function AuthIndex() {
  return <Redirect href="/auth/sign-in" />;
}
