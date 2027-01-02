import { accountFace } from '../ui/avatar.js';

/** The face of whoever is signed in, with their card in the tree once it is open. */
export const myFace = ({ store, access, ix }) => accountFace(store.email, access && ix?.byId.get(access.me));
