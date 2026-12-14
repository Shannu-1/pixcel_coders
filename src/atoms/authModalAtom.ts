import { atom } from 'recoil';

// This is the key fix: We add 'connect' as a valid type
// We can also add 'debug' for later
export type AuthModalView = 'login' | 'signup' | 'resetPassword' | 'connect' | 'debug';

export interface AuthModalState {
  open: boolean;
  view: AuthModalView;
}

const defaultModalState: AuthModalState = {
  open: false,
  view: 'login', // 'login' is still the default
};

export const authModalState = atom<AuthModalState>({
  key: 'authModalState',
  default: defaultModalState,
});