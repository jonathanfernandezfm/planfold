import { contextBridge } from 'electron'

// Real API is added in a later plan.
contextBridge.exposeInMainWorld('planfold', {})
