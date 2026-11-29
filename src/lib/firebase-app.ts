import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { firebaseProjectId } from "./firebase-config";

const firebaseConfig = {
  projectId: firebaseProjectId,
  appId: "1:618906886838:web:918dcad600da799b443c17",
  storageBucket: "gen-lang-client-0895523105.firebasestorage.app",
  apiKey: "AIzaSyCfYP6ikKjhQjWk-DEjvKu-FX2UrFZsqp4",
  authDomain: "gen-lang-client-0895523105.firebaseapp.com",
  messagingSenderId: "618906886838",
  measurementId: "G-EW0S94ZG57",
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

export { app, auth };
