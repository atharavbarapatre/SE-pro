// ============================================
// Firebase Configuration - Sau Saree Studio
// ============================================

const firebaseConfig = {
  apiKey: "AIzaSyAbv6NN2mpdGX7N7G1peqH-ZbNG0pzs9tw",
  authDomain: "sau-saree-studio.firebaseapp.com",
  projectId: "sau-saree-studio",
  storageBucket: "sau-saree-studio.firebasestorage.app",
  messagingSenderId: "60282592028",
  appId: "1:60282592028:web:8b6478950b072e9d7138d9"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);

// Initialize services
const auth = firebase.auth();
const db = firebase.firestore();

// Admin email (change as needed)
const ADMIN_EMAIL = 'admin@sausaree.com';
