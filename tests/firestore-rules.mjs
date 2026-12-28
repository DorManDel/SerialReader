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
 await assertSucceeds(updateDoc(book(reader),{stamped:true,updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(book(reader),{stamped:'yes',updatedAt:serverTimestamp()}));
 const cover=db=>doc(db,'users','reader','covers','b1'),img='data:image/webp;base64,UklGRg==';
 await assertSucceeds(setDoc(cover(reader),{image:img,updatedAt:serverTimestamp()}));
 await assertSucceeds(setDoc(cover(reader),{image:'',updatedAt:serverTimestamp()}));
 await assertSucceeds(getDoc(cover(reader)));
 for(const db of [partner,stranger,guest]){await assertFails(getDoc(cover(db)));await assertFails(setDoc(cover(db),{image:img,updatedAt:serverTimestamp()}));await assertFails(getDocs(collection(db,'users','reader','covers')));}
 await assertFails(setDoc(cover(reader),{image:'https://example.com/x.png',updatedAt:serverTimestamp()}));
 await assertFails(setDoc(cover(reader),{image:'data:image/svg+xml;base64,PHN2Zz4=',updatedAt:serverTimestamp()}));
 await assertFails(setDoc(cover(reader),{image:'data:image/webp;base64,'+'A'.repeat(700001),updatedAt:serverTimestamp()}));
 await assertFails(setDoc(cover(reader),{image:img,owner:'x',updatedAt:serverTimestamp()}));
 await assertSucceeds(deleteDoc(cover(reader)));
 await env.withSecurityRulesDisabled(async c=>{await setDoc(doc(c.firestore(),'users','reader','assets','bookplate'),{image:img})});
 await assertSucceeds(getDoc(doc(reader,'users','reader','assets','bookplate')));
 for(const db of [reader,partner])await assertFails(setDoc(doc(db,'users','reader','assets','bookplate'),{image:img}));
 await assertFails(getDoc(doc(partner,'users','reader','assets','bookplate')));
 await assertSucceeds(setDoc(doc(reader,'users','reader','settings','preferences'),{bookplate:{place:'page',auto:true,asked:true},updatedAt:serverTimestamp()}));
 await assertFails(setDoc(doc(reader,'users','reader','settings','preferences'),{bookplate:{place:'spine'},updatedAt:serverTimestamp()}));
 await assertFails(setDoc(doc(reader,'users','reader','settings','preferences'),{bookplate:{place:'page',image:img},updatedAt:serverTimestamp()}));
 await assertSucceeds(deleteDoc(book(reader)));
 console.log('PASS: private records, rejected anonymous and cross-user access, validated writes, no privilege escalation, messages closed; covers and bookplate private, validated and read-only where needed');
} finally {await env.cleanup();}
