const assert=require('node:assert/strict'),s=require('../dist/sync-core.js');
const a=s.defaults(),b=s.clone(a);
b.books.push({id:'abc',title:'Test',author:'Author',status:'Reading',notes:'private',cover:'data:image/png;base64,x'});
assert.deepEqual(s.diff(a,b),[{type:'create',id:'abc',data:{title:'Test',author:'Author',status:'Reading',notes:'private',cover:'',sourceUrl:''}}]);
const c=s.clone(b);c.books[0].notes='new';c.goal=30;c.logs=[{private:'log'}];
assert.deepEqual(s.diff(b,c),[{type:'update',id:'abc',data:{notes:'new'}},{type:'prefs',data:{goal:30}}]);
const d=s.clone(c);d.books=[];assert.deepEqual(s.diff(c,d),[{type:'delete',id:'abc'}]);
assert.deepEqual(s.diff(c,s.clone(c)),[]);
assert.throws(()=>s.cleanBook({id:'../other'}));
assert.equal(s.status({ready:true,connected:true,pending:2}),'Saving 2 changes');
assert.equal(s.status({ready:true,connected:true}),'Synced');
assert.equal(s.status({ready:true,connected:false,pending:1}),'Offline · 1 change waiting');
assert.equal(s.status({ready:true,connected:true,failed:true,pending:3}),'3 changes waiting · retrying');
assert.equal(s.status({ready:true,connected:true,conflicts:1}),'1 edit needs your choice');
console.log('PASS: create/update/delete diff, metadata exclusions, URL sanitation, private logs and status');

// ---- three-way merge ----
const bk=(id,x={})=>({id,title:'T'+id,author:'A',status:'Reading',genres:['X'],pages:300,current:50,minutes:10,notes:'',rating:0,order:0,...x});
let m=s.merge([bk(1)],[bk(1,{notes:'phone'})],[bk(1,{rating:4})]);
assert.deepEqual([m.books[0].notes,m.books[0].rating,m.conflicts.length],['phone',4,0],'different fields merge');
m=s.merge([bk(1)],[bk(1,{current:30})],[bk(1)]);assert.equal(m.books[0].current,30,'going back in a book is a normal edit');
m=s.merge([bk(1)],[bk(1,{current:30})],[bk(1,{current:80})]);assert.deepEqual([m.books[0].current,m.conflicts[0].mine,m.conflicts[0].theirs],[80,30,80],'both moved: ask, never take the highest silently');
m=s.merge([bk(1)],[bk(1,{current:80})],[bk(1,{current:80})]);assert.equal(m.conflicts.length,0,'same edit twice is not a conflict');
m=s.merge([bk(1)],[],[bk(1)]);assert.deepEqual([m.books.length,m.conflicts.length],[0,0],'deleted here');
m=s.merge([bk(1)],[bk(1)],[]);assert.deepEqual([m.books.length,m.conflicts.length],[0,0],'deleted there: an old device does not bring it back');
m=s.merge([bk(1)],[bk(1,{notes:'mine'})],[]);assert.deepEqual([m.books.length,m.conflicts[0].field,m.conflicts[0].mine.notes],[0,'*deleted-there','mine'],'deleted there, edited here: kept for a choice');
m=s.merge([bk(1)],[],[bk(1,{notes:'theirs'})]);assert.deepEqual([m.books.length,m.conflicts[0].field],[1,'*deleted-here'],'deleted here, edited there: shown until a choice');
m=s.merge([],[bk(2)],[bk(1)]);assert.equal(m.books.length,2,'new on both sides');
m=s.merge([bk(1)],[bk(1,{genres:['X','Y']})],[bk(1,{genres:['Z']})]);assert.deepEqual(m.books[0].genres.sort(),['Y','Z'],'genres merge as a set');
m=s.merge([bk(1)],[bk(1,{order:5})],[bk(1,{order:9})]);assert.equal(m.conflicts.length,0,'shelf order never asks');
const c0=[{id:1,field:'current',mine:30,theirs:80}];
assert.equal(s.addConflicts(c0,[],[bk(1,{current:80})]).length,1);assert.equal(s.addConflicts(c0,[],[bk(1,{current:30})]).length,0,'closed once my value is in the library');assert.equal(s.addConflicts(c0,[],[]).length,0);
assert.deepEqual(s.mergePrefs({goal:24,theme:'a'},{goal:30,theme:'a'},{goal:24,theme:'b'}),{goal:30,theme:'b'});
// Any order of two offline devices ends with the same library and no lost value.
{const base=[bk(1),bk(2),bk(3)],a=[bk(1,{notes:'a'}),bk(2,{current:60})],b=[bk(1,{rating:5}),bk(2,{current:40}),bk(3),bk(4)];
 const run=(x,y)=>{const first=s.merge(base,x,base).books,r=s.merge(base,y,first);return r};const ab=run(a,b),ba=run(b,a),view=r=>r.books.map(k=>[k.id,k.notes,k.rating]).sort();
 assert.deepEqual(view(ab),view(ba));assert.deepEqual([ab.conflicts[0].mine,ab.conflicts[0].theirs].sort(),[ba.conflicts[0].mine,ba.conflicts[0].theirs].sort());}
console.log('PASS: three-way merge, deletion markers, backward progress, conflicts kept, order independence');
