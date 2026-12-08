// js/firebase-config.js - Inicialización de Firebase en la PWA

const firebaseConfig = {
  apiKey: "AIzaSyB0RgfMeG8Egh_WL-NOiBchYoLTEF3nEts",
  authDomain: "devconnect-pwa-4597e.firebaseapp.com",
  projectId: "devconnect-pwa-4597e",
  storageBucket: "devconnect-pwa-4597e.firebasestorage.app",
  messagingSenderId: "683609021353",
  appId: "1:683609021353:web:0359cc2c552ccc6408c2b8",
  measurementId: "G-397BQKR55K"
};

// Inicializamos Firebase con la librería compat
firebase.initializeApp(firebaseConfig);

// Obtenemos referencia al servicio de Cloud Firestore
const dbFirestore = firebase.firestore();

console.log('[Firebase] Conexión establecida con el proyecto:', firebaseConfig.projectId);