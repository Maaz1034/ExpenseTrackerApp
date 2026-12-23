import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  Alert, Animated, FlatList, KeyboardAvoidingView, Platform, SafeAreaView,
  ScrollView, StatusBar, StyleSheet, Text, TextInput, TouchableOpacity, View
} from 'react-native';
import * as SQLite from 'expo-sqlite';

const dbPromise = SQLite.openDatabaseAsync('pockettrack_premium.db');
const C = {bg:'#081225', panel:'#111F36', panel2:'#172943', blue:'#5685FF', cyan:'#48D6D2',
  white:'#F5F7FF', muted:'#91A2BD', green:'#35D39A', red:'#FF7185', line:'#243650', gold:'#FFC86B'};
const categories = [
  ['Food','🍔'],['Transport','🚕'],['Shopping','🛍️'],['Bills','💡'],
  ['Education','📚'],['Health','💊'],['Salary','💼'],['Other','✨']
];
const money = n => 'Rs. ' + Number(n || 0).toLocaleString('en-PK',{maximumFractionDigits:0});
const today = () => new Date().toISOString().slice(0,10);

export default function App() {
  const [db,setDb]=useState(null), [user,setUser]=useState(null), [mode,setMode]=useState('login');
  const [name,setName]=useState(''), [email,setEmail]=useState(''), [password,setPassword]=useState('');
  const [tab,setTab]=useState('Home'), [rows,setRows]=useState([]), [query,setQuery]=useState('');
  const [modal,setModal]=useState(false), [editing,setEditing]=useState(null);
  const [kind,setKind]=useState('Expense'), [amount,setAmount]=useState(''), [category,setCategory]=useState('Food');
  const [date,setDate]=useState(today()), [note,setNote]=useState('');
  const [budget,setBudget]=useState('30000'), [goal,setGoal]=useState('50000');
  const fade=useRef(new Animated.Value(0)).current;
  const rise=useRef(new Animated.Value(18)).current;

  useEffect(()=>{(async()=>{
    try {
      const d=await dbPromise;
      await d.execAsync(`PRAGMA journal_mode=WAL;
        CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL,email TEXT UNIQUE NOT NULL,password TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS transactions(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL,type TEXT NOT NULL,amount REAL NOT NULL,category TEXT NOT NULL,date TEXT NOT NULL,description TEXT);`);
      setDb(d);
    } catch(e){Alert.alert('Database error',e.message);}
  })();},[]);
  useEffect(()=>{if(user){Animated.parallel([
    Animated.timing(fade,{toValue:1,duration:650,useNativeDriver:true}),
    Animated.spring(rise,{toValue:0,useNativeDriver:true,friction:7})
  ]).start();}},[user,tab]);

  async function refresh(uid=user?.id){
    if(!db||!uid)return;
    const data=await db.getAllAsync('SELECT * FROM transactions WHERE user_id=? ORDER BY date DESC,id DESC',uid);
    setRows(data);
  }
  async function auth(){
    if(!db)return Alert.alert('Please wait','Preparing local database...');
    const e=email.trim().toLowerCase();
    if(!/^\S+@\S+\.\S+$/.test(e))return Alert.alert('Check email','Enter a valid email address.');
    if(password.length<6)return Alert.alert('Password too short','Use at least 6 characters.');
    try{
      let u;
      if(mode==='signup'){
        if(name.trim().length<2)return Alert.alert('Name required','Enter your name.');
        const r=await db.runAsync('INSERT INTO users(name,email,password) VALUES(?,?,?)',name.trim(),e,password);
        u={id:r.lastInsertRowId,name:name.trim(),email:e};
      }else{
        u=await db.getFirstAsync('SELECT id,name,email FROM users WHERE email=? AND password=?',e,password);
        if(!u)return Alert.alert('Login failed','Incorrect details. Create an account if this is your first visit.');
      }
      setUser(u); await refresh(u.id);
    }catch(err){Alert.alert('Account error',String(err.message).includes('UNIQUE')?'This email is already registered. Please log in.':err.message);}
  }
  function openForm(item=null){
    setEditing(item);setKind(item?.type||'Expense');setAmount(item?String(item.amount):'');
    setCategory(item?.category||'Food');setDate(item?.date||today());setNote(item?.description||'');setModal(true);
  }
  async function save(){
    const v=Number(amount);
    if(!Number.isFinite(v)||v<=0)return Alert.alert('Invalid amount','Enter an amount greater than zero.');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return Alert.alert('Invalid date','Use YYYY-MM-DD.');
    try{
      if(editing) await db.runAsync('UPDATE transactions SET type=?,amount=?,category=?,date=?,description=? WHERE id=? AND user_id=?',kind,v,category,date,note.trim(),editing.id,user.id);
      else await db.runAsync('INSERT INTO transactions(user_id,type,amount,category,date,description) VALUES(?,?,?,?,?,?)',user.id,kind,v,category,date,note.trim());
      await refresh();setModal(false);
    }catch(e){Alert.alert('Could not save',e.message);}
  }
  function remove(id){
    Alert.alert('Delete transaction?','This record will be removed from this device.',[
      {text:'Cancel',style:'cancel'},
      {text:'Delete',style:'destructive',onPress:async()=>{await db.runAsync('DELETE FROM transactions WHERE id=? AND user_id=?',id,user.id);refresh();}}
    ]);
  }
  const income=rows.filter(x=>x.type==='Income').reduce((s,x)=>s+x.amount,0);
  const expense=rows.filter(x=>x.type==='Expense').reduce((s,x)=>s+x.amount,0);
  const balance=income-expense;
  const month= today().slice(0,7);
  const monthExpense=rows.filter(x=>x.type==='Expense'&&x.date.startsWith(month)).reduce((s,x)=>s+x.amount,0);
  const budgetValue=Math.max(1,Number(budget)||1);
  const filtered=useMemo(()=>rows.filter(x=>(x.category+' '+(x.description||'')+' '+x.date+' '+x.type).toLowerCase().includes(query.toLowerCase())),[rows,query]);
  const byCategory=categories.map(([label,emoji])=>({label,emoji,value:rows.filter(x=>x.type==='Expense'&&x.category===label).reduce((s,x)=>s+x.amount,0)})).filter(x=>x.value>0).sort((a,b)=>b.value-a.value);
  const maxCat=Math.max(1,...byCategory.map(x=>x.value));

  if(!user)return <SafeAreaView style={s.safe}><StatusBar barStyle="light-content" backgroundColor={C.bg}/>
    <View style={s.auth}>
      <View style={s.logo}><Text style={{fontSize:34}}>✦</Text></View>
      <Text style={s.brand}>PocketTrack</Text><Text style={s.tagline}>Your money. Your control.</Text>
      <View style={s.authCard}><Text style={s.h1}>{mode==='login'?'Welcome back':'Create your account'}</Text>
        {mode==='signup'&&<TextInput style={s.input} placeholder="Full name" placeholderTextColor={C.muted} value={name} onChangeText={setName}/>}
        <TextInput style={s.input} placeholder="Email address" placeholderTextColor={C.muted} autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail}/>
        <TextInput style={s.input} placeholder="Password (6+ characters)" placeholderTextColor={C.muted} secureTextEntry value={password} onChangeText={setPassword}/>
        <TouchableOpacity style={s.primary} onPress={auth}><Text style={s.primaryText}>{!db?'Preparing database…':mode==='login'?'Sign in':'Create account'}</Text></TouchableOpacity>
        <TouchableOpacity onPress={()=>setMode(mode==='login'?'signup':'login')}><Text style={s.link}>{mode==='login'?"New here? Create an account":"Already have an account? Sign in"}</Text></TouchableOpacity>
      </View>
      <Text style={s.footNote}>Private local storage • SQLite database</Text>
    </View></SafeAreaView>;

  return <SafeAreaView style={s.safe}><StatusBar barStyle="light-content" backgroundColor={C.bg}/>
    <View style={s.header}><View><Text style={s.headerSmall}>GOOD TO SEE YOU</Text><Text style={s.headerTitle}>Hi, {user.name.split(' ')[0]} 👋</Text></View>
      <TouchableOpacity style={s.avatar} onPress={()=>Alert.alert('PocketTrack','Logged in as '+user.email,[{text:'Log out',style:'destructive',onPress:()=>{setUser(null);setRows([]);setPassword('');setMode('login');}},{text:'Cancel'}])}><Text style={s.avatarText}>{user.name[0].toUpperCase()}</Text></TouchableOpacity>
    </View>
    {modal?<KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==='ios'?'padding':undefined}><ScrollView contentContainerStyle={s.form}>
      <TouchableOpacity onPress={()=>setModal(false)}><Text style={s.link}>← Back</Text></TouchableOpacity>
      <Text style={s.h1}>{editing?'Edit transaction':'New transaction'}</Text>
      <View style={s.switchRow}>{['Expense','Income'].map(k=><TouchableOpacity key={k} onPress={()=>setKind(k)} style={[s.switchBtn,kind===k&&s.switchActive]}><Text style={[s.switchText,kind===k&&s.switchTextActive]}>{k==='Expense'?'↘ Expense':'↗ Income'}</Text></TouchableOpacity>)}</View>
      <Text style={s.label}>AMOUNT (PKR)</Text><TextInput style={[s.input,s.amountInput]} placeholder="0.00" placeholderTextColor={C.muted} keyboardType="decimal-pad" value={amount} onChangeText={setAmount}/>
      <Text style={s.label}>CATEGORY</Text><View style={s.catGrid}>{categories.map(([c,em])=><TouchableOpacity key={c} onPress={()=>setCategory(c)} style={[s.catChip,category===c&&s.catChosen]}><Text style={{fontSize:19}}>{em}</Text><Text style={[s.catLabel,category===c&&{color:C.white}]}>{c}</Text></TouchableOpacity>)}</View>
      <Text style={s.label}>DATE (YYYY-MM-DD)</Text><TextInput style={s.input} value={date} onChangeText={setDate}/>
      <Text style={s.label}>NOTE</Text><TextInput style={s.input} placeholder="What was it for?" placeholderTextColor={C.muted} value={note} onChangeText={setNote}/>
      <TouchableOpacity style={s.primary} onPress={save}><Text style={s.primaryText}>{editing?'Update transaction':'Save transaction'}</Text></TouchableOpacity>
    </ScrollView></KeyboardAvoidingView>:<>
      <ScrollView contentContainerStyle={s.body}>
        {tab==='Home'&&<Animated.View style={{opacity:fade,transform:[{translateY:rise}]}}>
          <View style={s.balanceCard}><View style={s.cardTop}><Text style={s.cardEyebrow}>TOTAL AVAILABLE BALANCE</Text><Text style={s.spark}>✦</Text></View>
            <Text style={s.balance}>{money(balance)}</Text><Text style={s.balanceCaption}>Your income minus expenses</Text>
            <View style={s.cardStats}><View><Text style={s.statCaption}>↗ INCOME</Text><Text style={s.statValue}>{money(income)}</Text></View><View style={s.statDivider}/><View><Text style={s.statCaption}>↘ EXPENSES</Text><Text style={s.statValue}>{money(expense)}</Text></View></View>
          </View>
          <View style={s.sectionRow}><Text style={s.sectionTitle}>Quick overview</Text><Text style={s.muted}>All time</Text></View>
          <View style={s.quickGrid}><View style={s.quickCard}><Text style={s.quickEmoji}>💰</Text><Text style={s.quickValue}>{money(income)}</Text><Text style={s.muted}>Total income</Text></View><View style={s.quickCard}><Text style={s.quickEmoji}>🧾</Text><Text style={s.quickValue}>{money(expense)}</Text><Text style={s.muted}>Total spending</Text></View></View>
          <View style={s.sectionRow}><Text style={s.sectionTitle}>Recent activity</Text><TouchableOpacity onPress={()=>setTab('Activity')}><Text style={s.link}>See all →</Text></TouchableOpacity></View>
          {rows.slice(0,4).length?rows.slice(0,4).map(item=><Transaction key={item.id} item={item} onEdit={()=>openForm(item)} onDelete={()=>remove(item.id)}/>):<Empty/>}
        </Animated.View>}
        {tab==='Activity'&&<><Text style={s.pageTitle}>Your activity</Text><TextInput style={s.search} placeholder="Search transactions..." placeholderTextColor={C.muted} value={query} onChangeText={setQuery}/>
          {filtered.length?filtered.map(item=><Transaction key={item.id} item={item} onEdit={()=>openForm(item)} onDelete={()=>remove(item.id)}/>):<Empty/>}</>}
        {tab==='Insights'&&<><Text style={s.pageTitle}>Spending insights</Text><View style={s.insightCard}><Text style={s.label}>THIS MONTH'S SPENDING</Text><Text style={s.insightBig}>{money(monthExpense)}</Text><Text style={s.muted}>{monthExpense<=budgetValue?'You are within your budget.':'You have crossed your monthly budget.'}</Text><View style={s.progressBg}><View style={[s.progressFill,{width:Math.min(100,monthExpense/budgetValue*100)+'%',backgroundColor:monthExpense>budgetValue?C.red:C.cyan}]}/></View><Text style={s.muted}>{Math.round(monthExpense/budgetValue*100)}% of monthly budget</Text></View>
          <Text style={s.sectionTitle}>Spending by category</Text>{byCategory.length?byCategory.map(x=><View key={x.label} style={s.barRow}><Text style={s.barEmoji}>{x.emoji}</Text><View style={{flex:1}}><View style={s.barTitleRow}><Text style={s.rowTitle}>{x.label}</Text><Text style={s.rowAmount}>{money(x.value)}</Text></View><View style={s.progressBg}><View style={[s.progressFill,{width:(x.value/maxCat*100)+'%'}]}/></View></View></View>):<Empty/>}</>}
        {tab==='Budget'&&<><Text style={s.pageTitle}>Budget & savings</Text><View style={s.insightCard}><Text style={s.label}>MONTHLY SPENDING LIMIT (PKR)</Text><TextInput style={s.input} keyboardType="numeric" value={budget} onChangeText={setBudget}/><Text style={s.insightBig}>{money(Math.max(0,budgetValue-monthExpense))}</Text><Text style={s.muted}>Remaining from your monthly budget</Text><View style={s.progressBg}><View style={[s.progressFill,{width:Math.min(100,monthExpense/budgetValue*100)+'%'}]}/></View></View>
          <View style={s.insightCard}><Text style={s.label}>SAVINGS GOAL (PKR)</Text><TextInput style={s.input} keyboardType="numeric" value={goal} onChangeText={setGoal}/><Text style={s.insightBig}>{money(Math.max(0,balance))}</Text><Text style={s.muted}>Current balance toward your goal of {money(Number(goal)||0)}</Text><View style={s.progressBg}><View style={[s.progressFill,{width:Math.min(100,Math.max(0,balance)/(Number(goal)||1)*100)+'%',backgroundColor:C.green}]}/></View></View>
        </>}
      </ScrollView>
      <TouchableOpacity style={s.fab} onPress={()=>openForm()}><Text style={s.fabText}>＋ Add transaction</Text></TouchableOpacity>
      <View style={s.nav}>{[['Home','⌂'],['Activity','⇄'],['Insights','▥'],['Budget','◎']].map(([t,ic])=><TouchableOpacity key={t} onPress={()=>setTab(t)} style={s.navItem}><Text style={[s.navIcon,tab===t&&{color:C.blue}]}>{ic}</Text><Text style={[s.navText,tab===t&&{color:C.blue}]}>{t}</Text></TouchableOpacity>)}</View>
    </>}
  </SafeAreaView>;
}

function Transaction({item,onEdit,onDelete}){
  const cat=categories.find(x=>x[0]===item.category);
  return <View style={s.tx}><View style={s.txIcon}><Text style={{fontSize:20}}>{cat?.[1]||'✨'}</Text></View><View style={{flex:1}}><Text style={s.rowTitle}>{item.category}</Text><Text style={s.muted}>{item.date}{item.description?' · '+item.description:''}</Text><View style={s.actionRow}><TouchableOpacity onPress={onEdit}><Text style={s.linkSmall}>Edit</Text></TouchableOpacity><TouchableOpacity onPress={onDelete}><Text style={s.deleteSmall}>Delete</Text></TouchableOpacity></View></View><Text style={[s.rowAmount,{color:item.type==='Income'?C.green:C.red}]}>{item.type==='Income'?'+':'−'}{money(item.amount)}</Text></View>;
}
function Empty(){return <View style={s.empty}><Text style={{fontSize:38}}>🪙</Text><Text style={s.rowTitle}>Nothing here yet</Text><Text style={s.muted}>Add your first transaction to see your activity.</Text></View>;}


const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  auth: { flex: 1, justifyContent: 'center', padding: 24 },
  logo: {
    width: 72, height: 72, borderRadius: 24,
    backgroundColor: '#1C3762', alignItems: 'center',
    justifyContent: 'center', alignSelf: 'center', marginBottom: 14
  },
  brand: { fontSize: 32, fontWeight: '900', color: C.white, textAlign: 'center' },
  tagline: { color: C.muted, textAlign: 'center', marginTop: 5, marginBottom: 30 },
  authCard: {
    backgroundColor: C.panel, padding: 20, borderRadius: 24,
    borderWidth: 1, borderColor: C.line
  },
  h1: { fontSize: 25, fontWeight: '800', color: C.white, marginBottom: 18 },
  input: {
    backgroundColor: C.panel2, borderWidth: 1, borderColor: C.line,
    borderRadius: 14, padding: 15, color: C.white, fontSize: 15, marginBottom: 13
  },
  primary: {
    backgroundColor: C.blue, padding: 16, borderRadius: 14,
    alignItems: 'center', marginTop: 7
  },
  primaryText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  link: { color: C.cyan, fontWeight: '700', textAlign: 'center', marginTop: 17 },
  footNote: { color: C.muted, textAlign: 'center', marginTop: 25, fontSize: 12 },

  header: {
    paddingHorizontal: 20, paddingVertical: 16,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'
  },
  headerSmall: { fontSize: 10, color: C.muted, fontWeight: '800', letterSpacing: 2 },
  headerTitle: { fontSize: 24, color: C.white, fontWeight: '800', marginTop: 4 },
  avatar: {
    width: 42, height: 42, borderRadius: 15, backgroundColor: '#244477',
    alignItems: 'center', justifyContent: 'center'
  },
  avatarText: { color: C.white, fontWeight: '900', fontSize: 18 },

  body: { paddingHorizontal: 18, paddingBottom: 120 },
  balanceCard: {
    backgroundColor: '#1B3D78', borderRadius: 25, padding: 21,
    marginTop: 8, overflow: 'hidden', borderWidth: 1, borderColor: '#31589A'
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between' },
  cardEyebrow: { color: '#C4D7FF', fontSize: 10, fontWeight: '800', letterSpacing: 1.5 },
  spark: { color: C.gold, fontSize: 20 },
  balance: { fontSize: 32, fontWeight: '900', color: '#fff', marginTop: 18 },
  balanceCaption: { color: '#C4D7FF', fontSize: 12, marginTop: 5 },
  cardStats: { flexDirection: 'row', marginTop: 25, alignItems: 'center' },
  statCaption: { fontSize: 10, color: '#C4D7FF', fontWeight: '800', letterSpacing: 1 },
  statValue: { fontSize: 15, color: '#fff', fontWeight: '800', marginTop: 6 },
  statDivider: {
    height: 35, width: 1, backgroundColor: '#5A78AE', marginHorizontal: 25
  },

  sectionRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', marginTop: 25, marginBottom: 13
  },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: C.white },
  muted: { fontSize: 12, color: C.muted, marginTop: 4 },
  quickGrid: { flexDirection: 'row', gap: 12 },
  quickCard: {
    flex: 1, backgroundColor: C.panel, borderRadius: 18, padding: 15,
    borderWidth: 1, borderColor: C.line
  },
  quickEmoji: { fontSize: 21 },
  quickValue: { color: C.white, fontSize: 16, fontWeight: '800', marginTop: 12 },
  tx: {
    backgroundColor: C.panel, borderRadius: 17, padding: 13,
    marginBottom: 10, flexDirection: 'row', alignItems: 'center',
    borderWidth: 1, borderColor: C.line, gap: 11
  },
  txIcon: {
    width: 43, height: 43, borderRadius: 14, backgroundColor: C.panel2,
    alignItems: 'center', justifyContent: 'center'
  },
  rowTitle: { color: C.white, fontWeight: '800', fontSize: 14 },
  rowAmount: { color: C.white, fontWeight: '800', fontSize: 13 },
  actionRow: { flexDirection: 'row', gap: 15, marginTop: 7 },
  linkSmall: { color: C.cyan, fontWeight: '700', fontSize: 11 },
  deleteSmall: { color: C.red, fontWeight: '700', fontSize: 11 },
  empty: {
    padding: 30, alignItems: 'center', backgroundColor: C.panel,
    borderRadius: 18, marginTop: 10
  },
  pageTitle: {
    fontSize: 27, color: C.white, fontWeight: '900', marginTop: 12, marginBottom: 18
  },
  search: {
    backgroundColor: C.panel, borderWidth: 1, borderColor: C.line,
    borderRadius: 14, padding: 14, color: C.white, marginBottom: 15
  },
  fab: {
    position: 'absolute', right: 18, bottom: 83, backgroundColor: C.blue,
    borderRadius: 28, paddingHorizontal: 20, paddingVertical: 15, elevation: 8
  },
  fabText: { color: '#fff', fontWeight: '900' },
  nav: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    backgroundColor: '#0D1A2E', borderTopWidth: 1, borderColor: C.line,
    flexDirection: 'row', justifyContent: 'space-around',
    paddingTop: 10, paddingBottom: Platform.OS === 'ios' ? 20 : 10
  },
  navItem: { alignItems: 'center', minWidth: 60 },
  navIcon: { fontSize: 21, color: C.muted },
  navText: { fontSize: 10, color: C.muted, marginTop: 3, fontWeight: '700' },

  form: { padding: 20, paddingBottom: 45 },
  switchRow: { flexDirection: 'row', gap: 10, marginBottom: 20 },
  switchBtn: {
    flex: 1, padding: 14, borderRadius: 13,
    backgroundColor: C.panel2, alignItems: 'center'
  },
  switchActive: { backgroundColor: C.blue },
  switchText: { color: C.muted, fontWeight: '800' },
  switchTextActive: { color: '#fff' },
  label: {
    fontSize: 10, color: C.muted, fontWeight: '900',
    letterSpacing: 1.4, marginBottom: 9, marginTop: 10
  },
  amountInput: { fontSize: 24, fontWeight: '900' },
  catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  catChip: {
    width: '23%', backgroundColor: C.panel2, paddingVertical: 12,
    borderRadius: 13, alignItems: 'center', borderWidth: 1, borderColor: C.line
  },
  catChosen: { borderColor: C.blue, backgroundColor: '#1C3762' },
  catLabel: { color: C.muted, fontSize: 10, marginTop: 5, fontWeight: '700' },

  insightCard: {
    backgroundColor: C.panel, borderRadius: 20, padding: 18,
    marginBottom: 18, borderWidth: 1, borderColor: C.line
  },
  insightBig: { fontSize: 27, fontWeight: '900', color: C.white, marginTop: 10 },
  progressBg: {
    height: 9, backgroundColor: C.panel2, borderRadius: 8,
    overflow: 'hidden', marginTop: 15, marginBottom: 8
  },
  progressFill: { height: 9, backgroundColor: C.cyan, borderRadius: 8 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 17 },
  barEmoji: { fontSize: 21 },
  barTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 7
  }
});

