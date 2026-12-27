/* Kanpur Kalesh: what people say. Short Hinglish lines of our own, family-friendly; and the little conversations with the
   named characters. Lines are picked by a number the caller gives, so two phones pick the same line for the same event. */
(function () {
  'use strict';
  const L = {
    bump: ['Arre arre arre!', 'Dekh ke chalo bhaiya!', 'Aankhein ghar chhod aaye kya?', 'Uff! Meri kamar!', 'Yeh sadak hai, kushti ka akhada nahi!', 'Dhakka mat do yaar!', 'Hadd hai!', 'Oye hero! Sambhal ke!', 'Mummy!', 'Aaj ka din hi kharab hai.', 'Bhai sahab, thoda tameez!', 'Lag gayi re!'],
    near: ['Baal baal bache!', 'Brake naam ki cheez hoti hai!', 'Arre dheere!', 'Hawa mein ud rahe ho kya?', 'Itni jaldi kahan ki?', 'Ram Ram! Bach gaya.', 'Udan khatola hai kya?', 'Dil dhadak gaya bhai!', 'Thoda dheere chalao beta.'],
    honk: ['Haan haan, sun liya!', 'Horn se sadak chaudi nahi hoti!', 'Ja raha hoon bhai!', 'Pee pee band karo!', 'Itna horn? Baraat hai kya?', 'Hat raha hoon, hat raha hoon.', 'Kaan phod doge kya?'],
    hey: ['Peeeep! Side do!', 'Hato hato!', 'Raste se hato bhaiya!', 'Arre beech sadak mein?'],
    taken: ['Arre meri gaadi!', 'Chor! Chor!', 'Vapas kar dena bhai, EMI baaki hai!', 'Oye! Petrol toh bharwa dena!', 'Meri gaadi le gaya!', 'Yeh kya tareeka hai?', 'Shaam tak lauta dena!'],
    stall: ['Mera thela!', 'Saare tamatar gaye!', 'Hey Bhagwan, mera saaman!', 'Ab kaun bharega nuksaan?', 'Subah se ek bohni nahi hui thi!', 'Samosa zameen pe? Paap lagega!'],
    boom: ['Diwali aa gayi kya?', 'Kaun hai re!', 'Bhaago!', 'Arre baap re!', 'Patakha? Abhi?', 'Dil ka daura padega!'],
    greet: ['Namaste bhaiya!', 'Ram Ram!', 'Aur, sab badhiya?', 'Kya haal hai?', 'Chai pee li?', 'Garmi bahut hai aaj.', 'Kanpur ki baat hi alag hai.', 'Lal Bangla mein naye ho kya?', 'Kanpur ke laddu khaye kabhi?', 'Aaj Green Park mein match hai kya?', 'Mausam badhiya hai aaj.', 'GT Road pe jam laga hai, lane se jao.', 'Paan khaoge? Bimal pe badhiya milta hai.', 'Ganga kinare gaye ho kabhi?', 'Bijli phir chali gayi thi subah.', 'Namaskar ji.', 'Salaam bhai jaan.', 'Sat Sri Akal ji.'],
    chase: ['Bhaag bhaag!', 'Havaldar aa gaya!', 'Aaj toh gaya yeh!', 'Lane mein ghus ja!', 'Waah, picture chal rahi hai!', 'Pakda jayega dekhna.'],
    caught: ['Pakda gaya!', 'Bola tha na!', 'Ab chowki ki chai piyo.', 'Shanti, shanti.'],
    f_call: ['Auto! Auto!', 'Bhaiya chaloge?', 'Idhar idhar!', 'Sawari hai, ruko!'],
    f_in: ['Chalo bhaiya, jaldi.', 'Meter se chaloge na?', 'Seedha chalo, bataati hoon.', 'AC nahi hai? Chalo koi baat nahi.', 'Thoda aaram se chalana.'],
    f_fast: ['Dheere! Dheere!', 'Plane nahi hai yeh!', 'Mujhe ghar jaana hai, upar nahi!', 'Bhaiya brake bhi hota hai!', 'Hanuman Chalisa padh loon?'],
    f_bump: ['Aaah! Gaddha!', 'Meri reedh ki haddi!', 'Dekh ke bhaiya!', 'Chai gir gayi meri!'],
    f_done: ['Bas bas, yahin rok do. Shukriya!', 'Badhiya chalaya! Yeh lo.', 'Chhutta rakh lo bhaiya.', 'Pahunch gaye! Dhanyavaad.'],
    f_late: ['Itni der? Paidal aa jaati!', 'Aadhe paise milenge.', 'Train chhoot gayi meri!'],
    f_left: ['Arre! Beech raste mein?', 'Yeh kya baat hui?', 'Paise nahi dungi!'],
    vendor0: ['Taaze phal le lo!', 'Kele dus ke chaar!', 'Amrood meethe meethe!', 'Santre le lo, Nagpur wale!'],
    vendor1: ['Garam samose! Garam!', 'Chaat khao, mast ho jao!', 'Aloo tikki tees ki!', 'Mirchi kam ya zyada?'],
    vendor2: ['Chai garam!', 'Kulhad wali chai!', 'Adrak wali chai, ek dum kadak!', 'Bun makhan ke saath loge?'],
    cop1: ['Oye! Ruk!', 'Seeti suni nahi?', 'Idhar aa, idhar!'],
    cop2: ['Ruk ja! Chalaan katega!', 'Licence dikha!', 'Bhaag mat, thak jaayega!'],
    cop3: ['Pakdo isko!', 'Wireless pe bata diya hai!', 'Aaj nahi chhodunga!'],
    cop4: ['Jeep bulao!', 'Poora thana aa raha hai!', 'Ghero isko!'],
    cop5: ['Poore Kanpur mein naakabandi!', 'Bahut ho gaya hero!', 'Ab toh gaya tu!'],
    bust: ['Chal, chowki chal. Chai meri taraf se.', 'Chalaan bhar aur seedha ghar ja.', 'Agli baar dhyan rakhna.'],
    bribe: ['Samosa? Garam hai! Chalo, aaj sirf chetavni. Dhyan se chalna.'],
    whistle: ['Pheeeep! Oye, ruk!', 'Pheeep! Wahin khade raho!', 'Seeti suni? Idhar aao!'],
    punch: ['Aah! Maara kyun?', 'Oye! Haath sambhal!', 'Arre! Yeh kya tareeka hai?', 'Mummy! Isne maara!'],
    flee: ['Bhaago yahan se!', 'Pagal hai kya yeh!', 'Main toh chala!'],
    spill: ['Arre! Dal chhalak gayi!', 'Tiffin sambhal ke beta!', 'Aadhi sabzi footboard pe hai!'],
    disc: ['Wah! Yeh jagah toh dekhne layak hai.', 'Photo toh banti hai yahan.', 'Kanpur ki shaan!'],
    cow: ['Mooo.', 'Mmmooo!', '...', 'Moo?'], dog: ['Bhow!', 'Bhow bhow!', 'Grrr...', 'Wuff!'], goat: ['Meh-eh-eh!', 'Baa!', 'Mehh.'],
    lost: ['Kahan gaya woh?', 'Nikal gaya... chhodo.', 'Agli baar pakdunga.'],
    getup: ['Uff...', 'Zinda hoon.', 'Yaad rakhunga!', 'Kya zamana aa gaya.'],
    grab: ['Chhodo mujhe!', 'Arre utaaro!', 'Yeh kya mazaak hai?'],
    throw: ['Aaaaah!', 'Udd gayaaa!', 'Mummyyyy!'],
    shop: ['Aao aao! Meetha paan ya saada?', 'Bimal Pan Palace mein swagat hai!', 'Banarasi patta, ek dum taaza!']
  };
  const pick = (k, n) => { const a = L[k]; return a ? a[((n % a.length) + a.length) % a.length] : ''; };
  // job lines: [before, on the way, won, lost]
  const JL = {
    1: ['Beta, scooter chalana aata hai? Lal Bangla chauraha tak jaake wapas aao.', 'Aaram se. Pehla gear, phir doosra.', 'Shabash! Haath saaf hai tumhara.', 'Koi nahi, phir se koshish karo.'],
    2: ['Teen ghar tiffin pahunchana hai: Shivkatra, KDA Colony, Lal Bangla. Dal chhalakni nahi chahiye: takkar aur deewar se bacho!', 'Aaram se beta, dal chhalak jayegi!', 'Sab ne kaha khana garam tha. Yeh lo.', 'Thandi roti kaun khaata hai? Phir se.'],
    3: ['Mujhe Ramadevi chauraha tak chhod do, auto se. Dheere chalana!', 'Gaddhe dekh ke!', 'Bahut aaram se laaye. Jeete raho.', 'Mausi ki kamar ka kya hoga? Phir se chalo.'],
    4: ['Jajmau mein ek sedan khadi hai. Bina kharonch ke garage tak laao.', 'Kharonch aayi toh paise kaat lunga!', 'Chamak rahi hai! Yeh lo poore paise.', 'Yeh gaadi hai ya dabba? Phir se laao.'],
    5: ['Ramadevi se Rail Bazar tak GT Road pe race. Mera bhatija bahut udta hai, hara do usko.', 'Accelerator dabao!', 'Bhatije ka muh dekhne layak tha!', 'Woh aage nikal gaya. Ek aur baar?'],
    6: ['Green Park ke paas bheed jama hai. Thoda sideways chala ke dikhao.', 'Aur ghumao! Aur!', 'Kya ghumar tha! Taaliyan!', 'Bheed ko maza nahi aaya.'],
    7: ['Aaj bazaar bahut shaant hai. Teen minute mein thoda hungama kar do, bas kisi ko chot na lage.', 'Thele! Thele dhoondo!', 'Poora mohalla jaag gaya!', 'Itni shanti? Phir se.'],
    8: ['Mall Road se ek tempo meri chitthiyon ki bori galat pate pe le ja raha hai. Uske peeche peeche chalo, par itna paas nahi ki woh sheeshe mein dekh le.', 'Na bahut paas, na bahut door. Bas peeche lage raho.', 'Pata mil gaya! Bori wapas aa gayi. Badhiya.', 'Tempo haath se nikal gaya. Phir se?'],
    9: ['Kidwai Nagar mein chaar jagah mele ke poster lagane hain. Har deewar pe poora ruko, tabhi poster chipkega.', 'Deewar ke paas ruko aur chipakne do!', 'Poore Kidwai Nagar mein poster hi poster!', 'Gond sookh gaya. Phir se.'],
    10: ['Ek wagon wala mera udhaar leke Barrage ki taraf bhaag raha hai. Civil Lines se peecha karo, teen baar thok ke roko.', 'Barrage paar nahi karna chahiye woh!', 'Udhaar wapas! Tum toh Kanpur ke hero ho.', 'Woh nikal gaya. Ek aur mauka?']
  };
  const WHO = { 0: 'Mausi', 1: 'Babloo Mistri', 2: 'Master ji', 3: 'Dada', 4: 'Havaldar', 5: 'Chhote Lal' };
  const ROLE = { 0: 'neighbourhood aunty, gives jobs', 1: 'runs the garage', 2: 'the tailor', 3: 'auto stand boss', 4: 'chowki constable', 5: 'paan shop, Bimal Pan Palace' };
  // a conversation: a list of steps {t: line, r: [[reply, next step or 'end' or 'job' or 'shop' or 'side12' …]]}
  function dialog(who, c) {
    const job = c.job, jn = job ? c.jname : '', mine = job && c.giver === who, where = c.giverName;
    const jobStep = mine ? { t: JL[job][0], r: [['Chalo, karte hain!', 'job'], ['Abhi nahi.', 'end']] } : job ? { t: 'Mere paas abhi kaam nahi. ' + where + ' ke paas jao, woh dhoond rahe the tumhe.', r: [['Theek hai.', 'end']] } : { t: 'Saare bade kaam ho gaye! Ab bas ghoomo, sawari uthao.', r: [['Wah!', 'end']] };
    const D = {
      0: [{ t: (c.heat ? 'Beta, havaldar tumhe dhoond raha hai! Pehle chhup jao. ' : c.done >= 10 ? 'Mera hero aa gaya! Poora mohalla tumhari baat karta hai. ' : c.done >= 4 ? 'Arre beta! Ab toh tum pakke Kanpuriye ho gaye. ' : 'Arre beta! Aa gaye? ') + (mine ? 'Ek kaam hai tumhare liye.' : 'Sab theek?'), r: [[mine ? 'Batao Mausi.' : 'Koi kaam hai?', 1], ['Kanpur mein kya dekhun?', 2], ['Bas milne aaya tha.', 'end']] }, jobStep,
        { t: 'Phool Bagh aur Mall Road shaam ko achhe lagte hain. Ganga Barrage pe hawa khao. Map kholo aur kahin bhi chhuo, raasta ban jayega.', r: [['Aur paas mein?', 3], ['Shukriya Mausi.', 'end']] }, { t: 'Lal Bangla ki lanes mein sunehre samose chhupe hain. Dhoondo toh inaam milta hai.', r: [['Yaad rakhunga.', 'end']] }],
      1: [{ t: (c.done >= 6 ? 'Aao ustaad! Poore Kanpur mein tumhari gaadi ke charche hain. ' : c.done >= 3 ? 'Aao aao, ab toh tum purane grahak ho. ' : 'Haan bhai, gaadi dikhao. ') + (mine ? 'Waise ek kaam bhi hai.' : ''), r: [['Garage dikhao.', 'shop'], [mine ? 'Kaam batao.' : 'Koi kaam hai?', 1], ['Kaunsi gaadi tez hai?', 2], ['Phir aata hoon.', 'end']] }, jobStep,
        { t: 'Sedan sabse tez, par lane mein scooter hi raja hai. Bus mat lena, mudti hi nahi. Drift ke liye brake aur drift saath dabao.', r: [['Samajh gaya.', 'end']] }],
      2: [{ t: (c.done >= 6 ? 'Aao aao, hero ke liye kursi lagao! ' : 'Aao aao. ') + 'Naye kapde dekhoge ya ' + (mine ? 'kaam chahiye?' : 'bas gapshap?'), r: [['Kapde dikhao.', 'shop'], [mine ? 'Kaam chahiye.' : 'Koi kaam hai?', 1], ['Mohalle ki khabar?', 2], ['Chalta hoon.', 'end']] }, jobStep,
        { t: 'Suna hai Jajmau wali pulia pe kal ek tempo ulat gaya, saare aaloo sadak pe. Aur haan, shaam ko GT Road pe havaldar zyada hote hain.', r: [['Achha!', 'end']] }],
      3: [{ t: 'Auto stand pe swagat. ' + (mine ? 'Bada kaam hai, karoge?' : 'Sawari uthani hai?'), r: [[mine ? 'Bada kaam batao.' : 'Bada kaam hai koi?', 1], ['Sawari uthani hai.', 'side11'], ['Dabba delivery?', 'side12'], ['Raasta batao.', 2]] }, jobStep,
        { t: 'Kanpur Central ke liye GT Road pakdo, seedha pashchim. Barrage ke liye Civil Lines se uttar. Raste mein neeli line ke peeche chalo.', r: [['Dhanyavaad Dada.', 'end']] }],
      4: [{ t: c.heat ? 'Tum! Idhar aao zara!' : c.busts > 2 ? 'Phir tum? Chowki ki chai itni pasand aa gayi?' : 'Haan? Sab shaant hai na mohalle mein?', r: [['Ji, bilkul shaant.', 1], ['Chalaan kaise bachta hai?', 2], ['Namaste, chalta hoon.', 'end']] }, { t: 'Shaant hi rahe toh achha. Thele mat girana, logon ko dhakka mat dena. Seeti bajegi toh ruk jaana.', r: [['Ji sahab.', 'end']] },
        { t: 'Bachta nahi hai. Par nazar se door raho toh gussa apne aap utar jaata hai. Gaadi badal lo ya Babloo se naya rang karwa lo, toh pehchaanna mushkil.', r: [['Samajh gaya!', 'end']] }],
      5: [{ t: 'Aao bhaiya! Bimal Pan Palace mein swagat hai. Kya loge?', r: [['Dukaan dikhao.', 'shop'], ['Yahan naya hoon. Kya karun?', 1], ['Kahan ghoomun?', 2], ['Bas dekh raha tha.', 'end']] },
        { t: 'Pehle Mausi se milo, woh yahin khadi hain, kaam deti hain. Scooter tumhara bahar khada hai. Atak jao toh upar "?" dabao.', r: [['Theek hai!', 'end']] },
        { t: 'Lal Bangla Road se seedha jao toh GT Road milegi. Wahan se Ramadevi ek taraf, Kanpur Central doosri taraf. Poora sheher khula hai!', r: [['Wah, chalta hoon.', 'end']] }]
    };
    return { name: WHO[who], role: ROLE[who], steps: D[who] || D[5] };
  }
  // two townspeople passing the time: who speaks (0 or 1) and the line; picked by what is going on around them
  const CHAT = {
    any: [[[0, 'Aaj subah se bijli nahi hai.'], [1, 'Inverter bhi baith gaya hoga.'], [0, 'Haath ka pankha zindabad.']], [[0, 'Kanpur ke laddu jaisa kuch nahi.'], [1, 'Aur uske baad kulfi.'], [0, 'Bas, ab bhookh lag gayi.']], [[0, 'Beta ka result aa gaya?'], [1, 'Pass ho gaya, mithai kal.']], [[0, 'GT Road pe phir jam hai.'], [1, 'Lane se nikal jao, scooter ho toh.']], [[0, 'Chai?'], [1, 'Kulhad wali.'], [0, 'Chalo.']], [[0, 'Kal match dekha?'], [1, 'Aakhri over mein saans ruk gayi thi!']], [[0, 'Aam ka mausam aa raha hai.'], [1, 'Dussehri ki peti abhi se bol di hai.']]],
    heat: [[[0, 'Yeh seeti kiske liye baj rahi hai?'], [1, 'Koi hero phir uljha hai havaldar se.'], [0, 'Chalo side ho jao.']], [[0, 'Havaldar aaj bahut daud raha hai.'], [1, 'Sehat ban jayegi uski.']]],
    night: [[[0, 'Raat ko hawa thandi ho jaati hai.'], [1, 'Ganga kinare aur bhi.']], [[0, 'Dukaan badhane ka time ho gaya.'], [1, 'Bas ek aakhri chai.']]],
    station: [[[0, 'Gaadi kitni late hai?'], [1, 'Do ghante. Yaani chaar.'], [0, 'Tab tak poori sabzi kha lete hain.']], [[0, 'Coolie! Coolie!'], [1, 'Saaman kam laya karo.']]],
    stadium: [[[0, 'Green Park mein match ho toh sheher ruk jaata hai.'], [1, 'Aur ticket kabhi nahi milta!']]],
    park: [[[0, 'Subah ki sair yahin achhi lagti hai.'], [1, 'Aur sair ke baad jalebi.']]],
    ghat: [[[0, 'Ganga maiya ka paani aaj shaant hai.'], [1, 'Naav wale ko bulao, ek chakkar ho jaye.']]],
    barrage: [[[0, 'Barrage pe shaam ki hawa!'], [1, 'Bhutta bhi mil jaye toh baat ban jaye.']]],
    job: [[[0, 'Yeh itni jaldi mein kahan ja raha hai?'], [1, 'Kaam pe hoga. Jaane do.']]],
    market: [[[0, 'Tamatar phir mehenge ho gaye.'], [1, 'Nimbu ka toh poochho hi mat.']]]
  };
  const chat = (ctx, n) => { const a = CHAT[ctx] && n % 3 ? CHAT[ctx] : CHAT.any; return a[((n >> 2) % a.length + a.length) % a.length]; };
  // the same key never gives the same line twice running
  const last = {}; const pickNR = (k, n) => { const a = L[k]; if (!a) return ''; let i = ((n % a.length) + a.length) % a.length; if (a.length > 1 && last[k] === i) i = (i + 1) % a.length; last[k] = i; return a[i]; };
  // English under the Hinglish, for the lines that matter to the story; anything not listed is shown as it is
  const EN = {};
  const en = (a, b) => { EN[a] = b; };
  { const J = [null,
    ['Can you ride a scooter? Go to Lal Bangla crossing and come back.', 'Easy does it. First gear, then second.', 'Well done! You have a steady hand.', 'Never mind, try again.'],
    ['Three tiffins to deliver. Do not spill the dal: keep away from walls and bumps!', 'Gently, the dal will spill!', 'Everyone said the food was hot. Here you go.', 'Who eats cold roti? Again.'],
    ['Drop me at Ramadevi crossing by auto. Drive gently!', 'Mind the potholes!', 'A very smooth ride. Bless you.', 'What about my poor back? Once more.'],
    ['A sedan is waiting in Jajmau. Bring it to the garage without a scratch.', 'One scratch and I cut your pay!', 'It shines! Here is the full amount.', 'Is this a car or a tin box? Bring it again.'],
    ['A race down GT Road, Ramadevi to Rail Bazar. My nephew flies. Beat him.', 'Foot down!', 'You should have seen his face!', 'He got ahead. Once more?'],
    ['A crowd has gathered near Green Park. Show them some sideways riding.', 'Slide more! More!', 'What a spin! Applause!', 'The crowd was not impressed.'],
    ['The bazaar is too quiet today. Three minutes of commotion, and nobody gets hurt.', 'Carts! Find the carts!', 'The whole neighbourhood woke up!', 'So quiet? Again.'],
    ['A tempo is taking my sack of letters to the wrong address. Follow it, but not so close that he sees you in the mirror.', 'Not too close, not too far. Stay behind.', 'We have the address! The sack is back.', 'The tempo slipped away. Again?'],
    ['Fair posters on four walls in Kidwai Nagar. Stop fully at each wall so the poster sticks.', 'Stop by the wall and let it stick!', 'Posters all over Kidwai Nagar!', 'The glue dried. Again.'],
    ['A wagon driver owes me money and is running for the Barrage. Chase him from Civil Lines and bump him three times.', 'He must not cross the Barrage!', 'Money back! You are the hero of Kanpur.', 'He got away. One more chance?']];
    for (let i = 1; i <= 10; i++) for (let k = 0; k < 4; k++) en(JL[i][k], J[i][k]);
    en(L.bribe[0], 'A samosa? And hot! All right, only a warning today. Ride carefully.'); en(L.bust[0], 'Come along to the chowki. The tea is on me.'); en(L.bust[1], 'Pay the fine and go straight home.'); en(L.bust[2], 'Be careful next time.');
    en(L.whistle[0], 'Peeep! Hey, stop!'); en(L.whistle[1], 'Peeep! Stay right there!'); en(L.whistle[2], 'Did you hear the whistle? Come here!'); en(L.lost[0], 'Where did he go?'); en(L.lost[1], 'Gone... let it be.'); en(L.lost[2], 'I will catch him next time.');
    en('Idhar aao! Kaam hai tumhare liye.', 'Come here! I have work for you.'); en('Chalo, karte hain!', 'Let us do it!'); en('Abhi nahi.', 'Not now.'); en('Garage dikhao.', 'Show me the garage.'); en('Kapde dikhao.', 'Show me the clothes.'); en('Dukaan dikhao.', 'Show me the shop.'); en('Koi kaam hai?', 'Any work?'); en('Ja raha hoon!', 'On my way!');
  }
  const sub = t => EN[t] || '';
  // map labels as they come from the survey are sometimes shouted, numbered or half a code: make them fit to read
  const label = s => { s = String(s || '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim(); if (/^[\d\W]+$/.test(s) || /^(yes|no|fixme|unnamed|null)$/i.test(s)) return ''; if (s === s.toUpperCase() && s.length > 4) s = s.toLowerCase().replace(/(^|[\s.(-])([a-z])/g, (m, a, b) => a + b.toUpperCase()); return s.length > 34 ? s.slice(0, 32).trim() + '…' : s; };
  // the first minute and the last
  const SCENE = {
    open: [[0, 'Arre beta, aa gaye Kanpur! Safar kaisa raha?', 'So you have reached Kanpur! How was the journey?'], [5, 'Bimal Pan Palace mein swagat hai. Pehla paan meri taraf se.', 'Welcome to Bimal Pan Palace. The first paan is on me.'], [0, 'Scooter bahar khada hai. Sheher bada hai, kaam bahut hai. Chalo shuru karein!', 'Your scooter is outside. The city is big and there is plenty to do. Let us begin!']],
    close: [[3, 'Udhaar wapas aa gaya. Poora auto stand tumhe salaam karta hai!', 'The money is back. The whole auto stand salutes you!'], [1, 'Garage ka darwaza tumhare liye hamesha khula hai, ustaad.', 'The garage door is always open for you, boss.'], [0, 'Mera beta ab poore Kanpur ka hero hai. Chalo, sabko laddu khilao!', 'My boy is the hero of all Kanpur now. Come, laddus for everyone!']]
  };
  const TIPS = ['Tap the map and touch any road: a blue line shows the way there.', 'Stay out of the havaldar’s sight for a while and tempers cool.', 'A fresh coat of paint at the garage makes you hard to recognise.', 'Call your own scooter from the pause menu when you are on foot.', 'Hold Brake and Drift together to slide round a corner.', 'Stuck? The round arrow button puts you back on the road.', 'Scooters fit in lanes that buses never will.', 'Mausi at Bimal Pan Palace always knows who has a job.', 'The whole of Kanpur is open: follow GT Road west to Kanpur Central.', 'Babloo at the garage mends a dented vehicle for a few rupees.'];
  window.KKTalk = { pick, pickNR, JL, WHO, ROLE, dialog, TIPS, L, chat, sub, label, SCENE };
})();
