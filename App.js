import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert, FlatList, I18nManager, KeyboardAvoidingView, Modal, Platform,
  Pressable, SafeAreaView, ScrollView, StatusBar, StyleSheet, Text,
  TextInput, View
} from 'react-native';
import * as SQLite from 'expo-sqlite';

I18nManager.allowRTL(true);
I18nManager.forceRTL(true);

const dbPromise = SQLite.openDatabaseAsync('nafas.db');
const CATEGORIES = ['خوراک', 'حمل‌ونقل', 'خانه و قبض', 'خرید', 'سلامت', 'آموزش', 'تفریح', 'سایر'];
const money = (n) => new Intl.NumberFormat('fa-IR').format(Math.round(Number(n) || 0)) + ' تومان';
const localDate = () => {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
};
const monthKey = () => localDate().slice(0, 7);
const today = localDate;
const parseAmount = (value) => Number(String(value).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[^0-9.]/g, ''));

export default function App() {
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState('home');
  const [transactions, setTransactions] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [budget, setBudget] = useState('0');
  const [modal, setModal] = useState('');
  const [kind, setKind] = useState('expense');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [subName, setSubName] = useState('');
  const [subAmount, setSubAmount] = useState('');
  const [subCycle, setSubCycle] = useState('ماهانه');

  useEffect(() => {
    (async () => {
      const db = await dbPromise;
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS transactions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          kind TEXT NOT NULL,
          amount REAL NOT NULL,
          category TEXT NOT NULL,
          note TEXT DEFAULT '',
          date TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS subscriptions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          amount REAL NOT NULL,
          cycle TEXT NOT NULL,
          created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      `);
      await refresh();
      const saved = await db.getFirstAsync('SELECT value FROM settings WHERE key = ?', 'monthly_budget');
      if (saved?.value) setBudget(saved.value);
      setReady(true);
    })().catch(e => Alert.alert('خطا در راه‌اندازی', String(e)));
  }, []);

  const refresh = async () => {
    const db = await dbPromise;
    setTransactions(await db.getAllAsync('SELECT * FROM transactions ORDER BY date DESC, id DESC'));
    setSubscriptions(await db.getAllAsync('SELECT * FROM subscriptions ORDER BY id DESC'));
  };

  const monthTransactions = useMemo(() => transactions.filter(x => x.date.startsWith(monthKey())), [transactions]);
  const income = monthTransactions.filter(x => x.kind === 'income').reduce((s, x) => s + x.amount, 0);
  const expenses = monthTransactions.filter(x => x.kind === 'expense').reduce((s, x) => s + x.amount, 0);
  const remaining = income - expenses;
  const budgetNumber = parseAmount(budget) || 0;
  const budgetPercent = budgetNumber > 0 ? Math.min(100, expenses / budgetNumber * 100) : 0;
  const monthlySubs = subscriptions.reduce((s, x) => s + (x.cycle === 'سالانه' ? x.amount / 12 : x.amount), 0);

  const saveTransaction = async () => {
    const value = parseAmount(amount);
    if (!value || value <= 0) return Alert.alert('مبلغ نامعتبر', 'یک مبلغ معتبر وارد کنید.');
    const db = await dbPromise;
    await db.runAsync(
      'INSERT INTO transactions (kind, amount, category, note, date) VALUES (?, ?, ?, ?, ?)',
      kind, value, category, note.trim(), today()
    );
    setAmount(''); setNote(''); setModal(''); await refresh(); setTab('transactions');
  };

  const saveSubscription = async () => {
    const value = parseAmount(subAmount);
    if (!subName.trim() || !value || value <= 0) return Alert.alert('اطلاعات ناقص', 'نام و مبلغ اشتراک را وارد کنید.');
    const db = await dbPromise;
    await db.runAsync('INSERT INTO subscriptions (name, amount, cycle, created_at) VALUES (?, ?, ?, ?)', subName.trim(), value, subCycle, today());
    setSubName(''); setSubAmount(''); setModal(''); await refresh();
  };

  const saveBudget = async () => {
    const value = parseAmount(budget);
    if (!value || value < 0) return Alert.alert('مبلغ نامعتبر', 'بودجه ماهانه را درست وارد کنید.');
    const db = await dbPromise;
    await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', 'monthly_budget', String(value));
    setBudget(String(value)); Alert.alert('ذخیره شد', 'بودجه ماهانه به‌روزرسانی شد.');
  };

  const removeTransaction = (id) => Alert.alert('حذف تراکنش', 'این تراکنش حذف شود؟', [
    { text: 'انصراف', style: 'cancel' },
    { text: 'حذف', style: 'destructive', onPress: async () => { const db = await dbPromise; await db.runAsync('DELETE FROM transactions WHERE id = ?', id); refresh(); } }
  ]);
  const removeSubscription = (id) => Alert.alert('حذف اشتراک', 'این اشتراک از فهرست حذف شود؟', [
    { text: 'انصراف', style: 'cancel' },
    { text: 'حذف', style: 'destructive', onPress: async () => { const db = await dbPromise; await db.runAsync('DELETE FROM subscriptions WHERE id = ?', id); refresh(); } }
  ]);

  const openTransaction = (type) => { setKind(type); setModal('transaction'); };
  const Card = ({ children, style }) => <View style={[styles.card, style]}>{children}</View>;
  const Button = ({ title, onPress, secondary = false, style }) => (
    <Pressable onPress={onPress} style={[styles.button, secondary && styles.secondaryButton, style]}>
      <Text style={[styles.buttonText, secondary && styles.secondaryButtonText]}>{title}</Text>
    </Pressable>
  );
  const Field = ({ label, value, onChangeText, placeholder, keyboardType = 'default' }) => (
    <View style={styles.fieldWrap}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor="#9AA6B2"
        keyboardType={keyboardType} style={styles.input} textAlign="right" />
    </View>
  );
  const Header = ({ title, subtitle }) => <View style={styles.header}><Text style={styles.headerTitle}>{title}</Text>{!!subtitle && <Text style={styles.headerSub}>{subtitle}</Text>}</View>;

  const renderTransaction = ({ item }) => (
    <Pressable onLongPress={() => removeTransaction(item.id)} style={styles.listRow}>
      <View style={styles.listIcon}><Text style={styles.listIconText}>{item.kind === 'income' ? '↙' : '↗'}</Text></View>
      <View style={styles.listMain}><Text style={styles.rowTitle}>{item.note || item.category}</Text><Text style={styles.rowSub}>{item.category} · {item.date}</Text></View>
      <Text style={[styles.rowAmount, item.kind === 'income' ? styles.positive : styles.negative]}>{item.kind === 'income' ? '+' : '−'}{money(item.amount)}</Text>
    </Pressable>
  );

  if (!ready) return <SafeAreaView style={styles.loading}><StatusBar barStyle="dark-content" /><Text style={styles.brand}>نَفَس</Text><Text style={styles.muted}>در حال آماده‌سازی فضای مالی شما…</Text></SafeAreaView>;

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" backgroundColor="#F4F7FA" />
      <View style={styles.topbar}><View><Text style={styles.brand}>نَفَس</Text><Text style={styles.brandSub}>مدیریت هوشمند هزینه‌ها</Text></View><View style={styles.avatar}><Text style={styles.avatarText}>ن</Text></View></View>

      {tab === 'home' && <ScrollView contentContainerStyle={styles.content}>
        <Header title="نمای کلی" subtitle="خلاصه وضعیت مالی این ماه" />
        <Card style={styles.balanceCard}>
          <Text style={styles.balanceLabel}>مانده خالص این ماه</Text>
          <Text style={styles.balanceValue}>{money(remaining)}</Text>
          <View style={styles.balanceLine}><Text style={styles.balanceHint}>درآمد {money(income)}</Text><Text style={styles.balanceHint}>هزینه {money(expenses)}</Text></View>
        </Card>
        <View style={styles.metricGrid}>
          <Card style={styles.metric}><Text style={styles.metricLabel}>درآمد</Text><Text style={[styles.metricValue, styles.positive]}>{money(income)}</Text></Card>
          <Card style={styles.metric}><Text style={styles.metricLabel}>هزینه</Text><Text style={[styles.metricValue, styles.negative]}>{money(expenses)}</Text></Card>
        </View>
        <Card>
          <View style={styles.sectionHead}><Text style={styles.sectionTitle}>بودجه ماهانه</Text><Text style={styles.smallMuted}>{budgetNumber ? Math.round(budgetPercent) + '٪ مصرف‌شده' : 'تنظیم‌نشده'}</Text></View>
          <View style={styles.progressTrack}><View style={[styles.progressFill, { width: budgetPercent + '%' }]} /></View>
          <Text style={styles.helper}>{budgetNumber ? `از ${money(budgetNumber)}، ${money(Math.max(0, budgetNumber - expenses))} باقی مانده است.` : 'برای کنترل بهتر مخارج، بودجه ماهانه تعیین کنید.'}</Text>
          <Button title="تنظیم بودجه" secondary onPress={() => setTab('settings')} />
        </Card>
        <View style={styles.sectionHead}><Text style={styles.sectionTitle}>دسترسی سریع</Text></View>
        <View style={styles.actionRow}><Button title="+ ثبت هزینه" onPress={() => openTransaction('expense')} style={styles.actionButton}/><Button title="+ ثبت درآمد" secondary onPress={() => openTransaction('income')} style={styles.actionButton}/></View>
        <Card>
          <View style={styles.sectionHead}><Text style={styles.sectionTitle}>آخرین تراکنش‌ها</Text><Pressable onPress={() => setTab('transactions')}><Text style={styles.link}>مشاهده همه</Text></Pressable></View>
          {transactions.slice(0, 4).length ? transactions.slice(0, 4).map(x => <View key={x.id}>{renderTransaction({item:x})}</View>) : <Text style={styles.empty}>هنوز تراکنشی ثبت نشده است.</Text>}
        </Card>
        <Card><Text style={styles.sectionTitle}>هزینه اشتراک‌ها</Text><Text style={styles.metricValue}>{money(monthlySubs)}</Text><Text style={styles.helper}>برآورد هزینه ماهانه اشتراک‌های ثبت‌شده</Text><Button title="مدیریت اشتراک‌ها" secondary onPress={() => setTab('subscriptions')} /></Card>
      </ScrollView>}

      {tab === 'transactions' && <View style={styles.flex}><Header title="تراکنش‌ها" subtitle="برای حذف هر مورد، آن را چند لحظه نگه دارید."/><View style={styles.actionRow}><Button title="ثبت هزینه" onPress={() => openTransaction('expense')} style={styles.actionButton}/><Button title="ثبت درآمد" secondary onPress={() => openTransaction('income')} style={styles.actionButton}/></View><FlatList data={transactions} keyExtractor={x => String(x.id)} renderItem={renderTransaction} contentContainerStyle={styles.listContent} ListEmptyComponent={<Text style={styles.empty}>هنوز تراکنشی ثبت نشده است.</Text>} /></View>}

      {tab === 'subscriptions' && <ScrollView contentContainerStyle={styles.content}><Header title="اشتراک‌ها" subtitle="سرویس‌های دوره‌ای و هزینه تمدید آن‌ها"/><Card style={styles.balanceCard}><Text style={styles.balanceLabel}>هزینه ماهانه تخمینی</Text><Text style={styles.balanceValue}>{money(monthlySubs)}</Text></Card><Button title="+ افزودن اشتراک" onPress={() => setModal('subscription')} />{subscriptions.length ? subscriptions.map(x => <Pressable key={x.id} onLongPress={() => removeSubscription(x.id)} style={styles.listRow}><View style={styles.listIcon}><Text style={styles.listIconText}>↻</Text></View><View style={styles.listMain}><Text style={styles.rowTitle}>{x.name}</Text><Text style={styles.rowSub}>{x.cycle} · نگه‌داشتن برای حذف</Text></View><Text style={styles.rowAmount}>{money(x.amount)}</Text></Pressable>) : <Text style={styles.empty}>اشتراکی ثبت نشده است.</Text>}</ScrollView>}

      {tab === 'settings' && <ScrollView contentContainerStyle={styles.content}><Header title="بودجه و تنظیمات" subtitle="هدف‌گذاری برای کنترل مخارج"/><Card><Text style={styles.sectionTitle}>بودجه کل ماهانه</Text><Text style={styles.helper}>مبلغی که می‌خواهید در یک ماه از آن بیشتر هزینه نکنید.</Text><Field label="بودجه (تومان)" value={budget} onChangeText={setBudget} placeholder="مثلاً ۲۰۰۰۰۰۰۰" keyboardType="numeric"/><Button title="ذخیره بودجه" onPress={saveBudget}/></Card><Card><Text style={styles.sectionTitle}>حریم خصوصی</Text><Text style={styles.helper}>اطلاعات مالی در پایگاه داده محلی SQLite روی همین دستگاه ذخیره می‌شود. این نسخه برای ثبت و تحلیل آفلاین طراحی شده و حساب کاربری یا همگام‌سازی ابری ندارد.</Text></Card><Card><Text style={styles.sectionTitle}>درباره نفس</Text><Text style={styles.helper}>نسخه ۱٫۰٫۰ · مدیریت مالی شخصی فارسی</Text></Card></ScrollView>}

      <View style={styles.tabbar}>
        {[['home','خانه','⌂'],['transactions','تراکنش','⇄'],['subscriptions','اشتراک‌ها','↻'],['settings','بودجه','⚙']].map(([key,label,icon]) =>
          <Pressable key={key} onPress={() => setTab(key)} style={styles.tabItem}><Text style={[styles.tabIcon, tab === key && styles.tabActive]}>{icon}</Text><Text style={[styles.tabLabel, tab === key && styles.tabActive]}>{label}</Text></Pressable>
        )}
      </View>

      <Modal visible={!!modal} transparent animationType="slide" onRequestClose={() => setModal('')}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalShade}>
          <View style={styles.modalCard}>
            <View style={styles.modalTop}><Text style={styles.modalTitle}>{modal === 'transaction' ? (kind === 'expense' ? 'ثبت هزینه جدید' : 'ثبت درآمد جدید') : 'افزودن اشتراک'}</Text><Pressable onPress={() => setModal('')}><Text style={styles.close}>✕</Text></Pressable></View>
            {modal === 'transaction' ? <>
              <Field label="مبلغ (تومان)" value={amount} onChangeText={setAmount} placeholder="مثلاً ۱۵۰۰۰۰" keyboardType="numeric"/>
              <Text style={styles.fieldLabel}>دسته‌بندی</Text>
              <View style={styles.chips}>{CATEGORIES.map(c => <Pressable key={c} onPress={() => setCategory(c)} style={[styles.chip, category === c && styles.chipSelected]}><Text style={[styles.chipText, category === c && styles.chipTextSelected]}>{c}</Text></Pressable>)}</View>
              <Field label="توضیحات (اختیاری)" value={note} onChangeText={setNote} placeholder="مثلاً خرید هفتگی"/>
              <Button title="ذخیره تراکنش" onPress={saveTransaction}/>
            </> : <>
              <Field label="نام سرویس" value={subName} onChangeText={setSubName} placeholder="مثلاً اینترنت یا فضای ابری"/>
              <Field label="مبلغ (تومان)" value={subAmount} onChangeText={setSubAmount} placeholder="مبلغ هر دوره" keyboardType="numeric"/>
              <Text style={styles.fieldLabel}>دوره پرداخت</Text><View style={styles.chips}>{['ماهانه','سالانه'].map(c => <Pressable key={c} onPress={() => setSubCycle(c)} style={[styles.chip, subCycle === c && styles.chipSelected]}><Text style={[styles.chipText, subCycle === c && styles.chipTextSelected]}>{c}</Text></Pressable>)}</View>
              <Button title="ذخیره اشتراک" onPress={saveSubscription}/>
            </>}
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe:{flex:1,backgroundColor:'#F4F7FA'}, flex:{flex:1}, loading:{flex:1,alignItems:'center',justifyContent:'center',backgroundColor:'#F4F7FA'},
  topbar:{paddingHorizontal:22,paddingTop:12,paddingBottom:16,flexDirection:'row',justifyContent:'space-between',alignItems:'center'},
  brand:{fontSize:27,fontWeight:'900',color:'#102A43',textAlign:'right'}, brandSub:{fontSize:12,color:'#718096',marginTop:1,textAlign:'right'},
  avatar:{width:42,height:42,borderRadius:15,backgroundColor:'#DCE8F1',alignItems:'center',justifyContent:'center'},avatarText:{fontSize:19,fontWeight:'800',color:'#176B87'},
  content:{paddingHorizontal:18,paddingBottom:30,gap:14}, header:{paddingTop:5,paddingBottom:4},headerTitle:{fontSize:22,fontWeight:'800',color:'#172B4D',textAlign:'right'},headerSub:{fontSize:12,color:'#718096',marginTop:5,textAlign:'right'},
  card:{backgroundColor:'#FFFFFF',borderRadius:20,padding:17,marginBottom:2,borderWidth:1,borderColor:'#EAF0F5'},
  balanceCard:{backgroundColor:'#102A43',borderColor:'#102A43',padding:21},balanceLabel:{color:'#C8D7E5',fontSize:13,textAlign:'right'},balanceValue:{fontSize:26,fontWeight:'900',color:'#FFFFFF',textAlign:'right',marginTop:8},balanceLine:{flexDirection:'row',justifyContent:'space-between',marginTop:17},balanceHint:{fontSize:11,color:'#D6E2EC'},
  metricGrid:{flexDirection:'row',gap:12},metric:{flex:1},metricLabel:{fontSize:12,color:'#718096',textAlign:'right'},metricValue:{fontSize:17,fontWeight:'800',color:'#172B4D',textAlign:'right',marginTop:8},
  positive:{color:'#14866D'},negative:{color:'#D15B58'},sectionHead:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginBottom:12},sectionTitle:{fontSize:15,fontWeight:'800',color:'#172B4D',textAlign:'right'},smallMuted:{fontSize:11,color:'#718096'},
  progressTrack:{height:9,backgroundColor:'#E8EEF3',borderRadius:9,overflow:'hidden'},progressFill:{height:9,backgroundColor:'#2C8C80',borderRadius:9},helper:{fontSize:12,color:'#718096',lineHeight:21,textAlign:'right',marginTop:10,marginBottom:12},
  button:{backgroundColor:'#176B87',paddingVertical:13,paddingHorizontal:17,borderRadius:13,alignItems:'center',justifyContent:'center',marginTop:10},buttonText:{color:'#FFFFFF',fontSize:13,fontWeight:'800'},secondaryButton:{backgroundColor:'#EAF2F6'},secondaryButtonText:{color:'#176B87'},
  actionRow:{flexDirection:'row',gap:10,marginBottom:13},actionButton:{flex:1},link:{fontSize:12,color:'#176B87',fontWeight:'700'},listContent:{paddingHorizontal:18,paddingBottom:30},
  listRow:{backgroundColor:'#FFFFFF',borderBottomWidth:1,borderBottomColor:'#EEF2F6',paddingVertical:14,paddingHorizontal:12,flexDirection:'row',alignItems:'center',gap:11},
  listIcon:{width:37,height:37,borderRadius:13,backgroundColor:'#EAF2F6',alignItems:'center',justifyContent:'center'},listIconText:{fontSize:20,color:'#176B87',fontWeight:'700'},
  listMain:{flex:1},rowTitle:{fontSize:13,fontWeight:'700',color:'#243B53',textAlign:'right'},rowSub:{fontSize:10,color:'#8293A3',marginTop:4,textAlign:'right'},rowAmount:{fontSize:12,fontWeight:'800',color:'#243B53',textAlign:'left'},
  empty:{textAlign:'center',color:'#8A9AAA',fontSize:12,padding:25},tabbar:{height:68,backgroundColor:'#FFFFFF',borderTopWidth:1,borderTopColor:'#E7EDF2',flexDirection:'row',justifyContent:'space-around',alignItems:'center',paddingBottom:5},
  tabItem:{alignItems:'center',justifyContent:'center',minWidth:65},tabIcon:{fontSize:20,color:'#91A1AF'},tabLabel:{fontSize:10,color:'#91A1AF',marginTop:3,fontWeight:'600'},tabActive:{color:'#176B87',fontWeight:'900'},
  fieldWrap:{marginTop:13,marginBottom:3},fieldLabel:{fontSize:12,color:'#526579',fontWeight:'700',textAlign:'right',marginBottom:7},input:{backgroundColor:'#F5F8FA',borderWidth:1,borderColor:'#E5ECF1',borderRadius:12,paddingHorizontal:13,paddingVertical:12,fontSize:14,color:'#172B4D'},
  modalShade:{flex:1,backgroundColor:'rgba(12,30,48,0.42)',justifyContent:'flex-end'},modalCard:{backgroundColor:'#FFFFFF',borderTopLeftRadius:25,borderTopRightRadius:25,padding:22,paddingBottom:30,maxHeight:'88%'},
  modalTop:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginBottom:14},modalTitle:{fontSize:18,fontWeight:'900',color:'#172B4D'},close:{fontSize:20,color:'#718096',padding:5},
  chips:{flexDirection:'row',flexWrap:'wrap',gap:7,marginTop:7,marginBottom:8},chip:{paddingHorizontal:12,paddingVertical:8,borderRadius:20,backgroundColor:'#F0F4F7'},chipSelected:{backgroundColor:'#DCEEF2'},chipText:{fontSize:11,color:'#607386'},chipTextSelected:{color:'#176B87',fontWeight:'800'},muted:{color:'#718096',marginTop:8}
});
