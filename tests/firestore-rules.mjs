import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc,setDoc,getDoc,updateDoc,deleteDoc,collection,getDocs,serverTimestamp } from 'firebase/firestore';
import {readFileSync} from 'node:fs';
const env=await initializeTestEnvironment({projectId:'demo-serialreader',firestore:{rules:readFileSync('firestore.rules','utf8')}});
const record=()=>({title:'Test book',author:'Test author',status:'Reading',rating:3,notes:'private note',updatedAt:serverTimestamp()});
try {
 await env.withSecurityRulesDisabled(async c=>{for(const id of ['reader','partner'])await setDoc(doc(c.firestore(),'members',id),{active:true});});
 const reader=env.authenticatedContext('reader').firestore(),partner=env.authenticatedContext('partner').firestore(), stranger=env.authenticatedContext('stranger').firestore(),guest=env.unauthenticatedContext().firestore();
 const book=(db)=>doc(db,'users','reader','books','b1');
 await assertSucceeds(getDoc(doc(reader,'members','reader')));
 await assertFails(getDoc(doc(partner,'members','reader')));
 await assertFails(setDoc(doc(stranger,'members','stranger'),{active:true}));
 await assertSucceeds(setDoc(book(reader),record()));
 await assertSucceeds(getDoc(book(reader)));
 await assertSucceeds(getDocs(collection(reader,'users','reader','books')));
 for(const db of [partner,stranger,guest]){await assertFails(getDoc(book(db)));await assertFails(setDoc(book(db),record()));await assertFails(deleteDoc(book(db)));await assertFails(getDocs(collection(db,'users','reader','books')));}
 await assertFails(updateDoc(book(reader),{rating:6,updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(book(reader),{cover:'data:image/png;base64,x',updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(book(reader),{role:'admin',updatedAt:serverTimestamp()}));
 await assertSucceeds(updateDoc(book(reader),{rating:5,updatedAt:serverTimestamp()}));
 await assertSucceeds(setDoc(doc(partner,'users','partner','settings','preferences'),{goal:24,updatedAt:serverTimestamp()}));
 await assertFails(getDoc(doc(reader,'users','partner','settings','preferences')));
 await assertFails(setDoc(doc(reader,'messages','m1'),{text:'test'}));
 await assertSucceeds(deleteDoc(book(reader)));
 console.log('PASS: private records, rejected anonymous and cross-user access, validated writes, no privilege escalation, messages closed');
} finally {await env.cleanup();}
