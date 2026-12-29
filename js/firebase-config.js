// Ordinary Firebase web configuration. These values are not administrative secrets.
// Leave the placeholders unchanged to keep the application in local prototype mode.

export const firebaseConfig = {
  apiKey: "AIzaSyAjTHC2yap0km-OTEqlaBHRx2hyhPQQSzs",
  authDomain: "thing1-44803.firebaseapp.com",
  projectId: "thing1-44803",
  storageBucket: "thing1-44803.firebasestorage.app",
  messagingSenderId: "172900891235",
  appId: "1:172900891235:web:58d76480e6e0710b9a1656",
};

export const useFirebaseEmulators = false;

export function isFirebaseConfigured() {
  return Boolean(
    firebaseConfig.apiKey &&
      firebaseConfig.projectId &&
      firebaseConfig.appId &&
      !String(firebaseConfig.apiKey).startsWith("YOUR_") &&
      !String(firebaseConfig.projectId).startsWith("YOUR_") &&
      !String(firebaseConfig.appId).startsWith("YOUR_")
  );
}
