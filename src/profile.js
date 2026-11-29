import { api } from './api'
import { createProfileStore } from './profile-store'

export const profileStore = createProfileStore({ api, storage: () => window.localStorage })
