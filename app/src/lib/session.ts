export const JWT_STORAGE_KEY = 'jwt'

// runs in <head> before the first paint, so signed-in visitors to login or signup never see the form on their way past
export const SIGNED_IN_SCRIPT = `try{if(localStorage.getItem('${JWT_STORAGE_KEY}'))document.documentElement.dataset.signedIn=''}catch(e){}`

export function clearSignedInMark() {
    delete document.documentElement.dataset.signedIn
}
