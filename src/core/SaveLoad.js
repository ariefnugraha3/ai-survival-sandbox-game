const SAVE = 'scraptech.save.v1'
const SETTINGS = 'scraptech.settings.v1'

const read = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key))
  } catch {
    return null
  }
}

const write = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

export const SaveLoad = {
  load: () => read(SAVE),
  save: (data) => write(SAVE, data),
  clear: () => localStorage.removeItem(SAVE),
}

export const Settings = {
  values: { quality: 'auto', volume: 0.7, sensitivity: 1, ...read(SETTINGS) },
  set(key, value) {
    this.values[key] = value
    write(SETTINGS, this.values)
  },
}
