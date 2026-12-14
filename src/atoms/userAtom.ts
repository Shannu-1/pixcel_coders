import { atom } from 'recoil';
import { User } from 'firebase/auth'; // Import the Firebase User type

// Define the type for our atom
// It can be a Firebase User object or null if logged out
type UserAtomState = User | null;

// Set the default state to null (no user logged in)
const defaultUserAtomState: UserAtomState = null;

export const userAtom = atom<UserAtomState>({
  key: 'userAtom',
  default: defaultUserAtomState,
});