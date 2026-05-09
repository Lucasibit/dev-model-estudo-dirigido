import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyD6FSIByIhKxn7FoeFm6oaKcQqYpE8WdPo",
  projectId: "mapalugares-50d61",
  storageBucket: "mapalugares-50d61.firebasestorage.app",
  appId: "1:367226964788:ios:7c598c4d6f7600e991b361"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
