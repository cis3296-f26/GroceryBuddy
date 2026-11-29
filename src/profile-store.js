/*
 * Profile and account requests.
 *
 *   GET    /api/accounts/profile/   -> profile object
 *   PATCH  /api/accounts/profile/   -> updated profile object
 *   DELETE /api/accounts/account/   -> 204
 *
 * Until the backend has the profile endpoint, answers are kept in this browser,
 * separately for each account.
 */

// Onboarding answer id -> profile field.
const FIELDS = {
  name: 'preferred_name',
  goal: 'goals',
  household: 'household',
  diet: 'diet',
  allergies: 'allergies',
  dislikes: 'dislikes',
  budget: 'budget',
  cooking: 'cooking',
}
const DETAIL_FIELDS = { diet: 'diet_detail', allergies: 'allergy_detail' }
const LIST_ANSWERS = ['goal', 'allergies']
// Sensitive answers: never sent to the server, only kept in this browser.
const DEVICE_ONLY = ['age', 'sex', 'height', 'weight']
// Older builds saved every account's answers under this one shared key.
const SHARED_KEY = 'groceryBuddyAnswers'
const NOT_BUILT = [404, 405, 501]

const empty = () => ({ answers: {}, details: {}, units: {} })
const keyFor = userId => `gb_profile_${userId}`

function toProfile({ answers, details }) {
  const profile = {}
  for (const [id, field] of Object.entries(FIELDS)) {
    profile[field] = answers[id] ?? (LIST_ANSWERS.includes(id) ? [] : '')
  }
  for (const [id, field] of Object.entries(DETAIL_FIELDS)) {
    profile[field] = details[id] ?? ''
  }
  return profile
}

function fromProfile(profile) {
  const result = empty()
  for (const [id, field] of Object.entries(FIELDS)) {
    if (profile?.[field]?.length) result.answers[id] = profile[field]
  }
  for (const [id, field] of Object.entries(DETAIL_FIELDS)) {
    if (profile?.[field]) result.details[id] = profile[field]
  }
  return result
}

function pickDeviceOnly({ answers, units }) {
  return {
    answers: Object.fromEntries(DEVICE_ONLY.filter(id => id in answers).map(id => [id, answers[id]])),
    details: {},
    units,
  }
}

export function createProfileStore({ api, storage }) {
  // Storage can be blocked or hold bad data; neither should break the page.
  function read(userId) {
    try {
      return { ...empty(), ...JSON.parse(storage().getItem(keyFor(userId)) || '{}') }
    } catch {
      return empty()
    }
  }

  function write(userId, data) {
    try {
      storage().setItem(keyFor(userId), JSON.stringify(data))
      return true
    } catch {
      return false
    }
  }

  function remove(key) {
    try {
      storage().removeItem(key)
    } catch {
      // Nothing to clean up if storage is unavailable.
    }
  }

  async function load(userId, { signal } = {}) {
    remove(SHARED_KEY)
    const local = read(userId)
    let profile
    try {
      profile = await api('accounts/profile/', { signal })
    } catch (error) {
      if (!NOT_BUILT.includes(error.status)) throw error
      return { ...local, connected: false }
    }
    const server = fromProfile(profile)
    // A new, empty server profile starts from what this browser already had.
    const source = Object.keys(server.answers).length ? server : local
    return {
      answers: { ...source.answers, ...pickDeviceOnly(local).answers },
      details: source.details,
      units: local.units,
      connected: true,
    }
  }

  async function save(userId, data) {
    try {
      await api('accounts/profile/', { method: 'PATCH', body: toProfile(data) })
    } catch (error) {
      if (!NOT_BUILT.includes(error.status)) throw error
      if (!write(userId, data)) throw new Error('This browser is blocking storage, so your answers could not be saved.', { cause: error })
      return { connected: false }
    }
    write(userId, pickDeviceOnly(data))
    return { connected: true }
  }

  async function deleteAccount(userId) {
    try {
      await api('accounts/account/', { method: 'DELETE' })
    } catch (error) {
      if (!NOT_BUILT.includes(error.status)) throw error
      throw new Error('Account deletion is not available yet. Your account has not been deleted.', { cause: error })
    }
    remove(keyFor(userId))
    remove(SHARED_KEY)
  }

  return { load, save, deleteAccount }
}
