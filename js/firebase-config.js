// js/firebase-config.js - Inicialización de Firebase en la PWA

const firebaseConfig = {
    apiKey: "TU_API_KEY_REAL",
    authDomain: "tu-proyecto-id.firebaseapp.com",
    projectId: "tu-proyecto-id",
    storageBucket: "tu-proyecto-id.appspot.com",
    messagingSenderId: "123456789",
    appId: "1:123456789:web:abcdef"
};

// Inicializamos Firebase
firebase.initializeApp(firebaseConfig);

// Obtenemos referencia al servicio de Cloud Firestore
const dbFirestore = firebase.firestore();

console.log('[Firebase] Conexión establecida con el proyecto:', firebaseConfig.projectId);