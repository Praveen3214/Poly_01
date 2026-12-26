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
    bribe: ['Samosa? ...Theek hai, jaa. Maine kuch nahi dekha.', 'Hari chutney bhi hai? Chal nikal.', 'Garam hai? Jaa, maaf kiya.'],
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
    2: ['Teen ghar tiffin pahunchana hai: Shivkatra, KDA Colony, Lal Bangla. Garam garam!', 'Dal thandi ho rahi hai beta!', 'Sab ne kaha khana garam tha. Yeh lo.', 'Thandi roti kaun khaata hai? Phir se.'],
    3: ['Mujhe Ramadevi chauraha tak chhod do, auto se. Dheere chalana!', 'Gaddhe dekh ke!', 'Bahut aaram se laaye. Jeete raho.', 'Mausi ki kamar ka kya hoga? Phir se chalo.'],
    4: ['Jajmau mein ek sedan khadi hai. Bina kharonch ke garage tak laao.', 'Kharonch aayi toh paise kaat lunga!', 'Chamak rahi hai! Yeh lo poore paise.', 'Yeh gaadi hai ya dabba? Phir se laao.'],
    5: ['Ramadevi se Rail Bazar tak GT Road pe race. Mera bhatija bahut udta hai, hara do usko.', 'Accelerator dabao!', 'Bhatije ka muh dekhne layak tha!', 'Woh aage nikal gaya. Ek aur baar?'],
    6: ['Green Park ke paas bheed jama hai. Thoda sideways chala ke dikhao.', 'Aur ghumao! Aur!', 'Kya ghumar tha! Taaliyan!', 'Bheed ko maza nahi aaya.'],
    7: ['Aaj bazaar bahut shaant hai. Teen minute mein thoda hungama kar do, bas kisi ko chot na lage.', 'Thele! Thele dhoondo!', 'Poora mohalla jaag gaya!', 'Itni shanti? Phir se.'],
    8: ['Mall Road se chitthiyan uthao: Civil Lines aur Phool Bagh pahunchani hain.', 'Daakiya kabhi late nahi hota.', 'Sab chitthiyan pahunch gayi. Badhiya.', 'Chitthi late, naukri gayi. Phir se.'],
    9: ['Kidwai Nagar mein chaar jagah poster lagane hain. Jaldi, gond sookh raha hai.', 'Agla deewar dhoondo!', 'Poore Kidwai Nagar mein poster hi poster!', 'Gond sookh gaya. Phir se.'],
    10: ['Ek wagon wala mera udhaar leke Barrage ki taraf bhaag raha hai. Civil Lines se peecha karo, teen baar thok ke roko.', 'Barrage paar nahi karna chahiye woh!', 'Udhaar wapas! Tum toh Kanpur ke hero ho.', 'Woh nikal gaya. Ek aur mauka?']
  };
  const WHO = { 0: 'Mausi', 1: 'Babloo Mistri', 2: 'Master ji', 3: 'Dada', 4: 'Havaldar Pandey', 5: 'Chhote Lal' };
  const ROLE = { 0: 'neighbourhood aunty, gives jobs', 1: 'runs the garage', 2: 'the tailor', 3: 'auto stand boss', 4: 'chowki constable', 5: 'paan shop, Bimal Pan Palace' };
  // a conversation: a list of steps {t: line, r: [[reply, next step or 'end' or 'job' or 'shop' or 'side12' …]]}
  function dialog(who, c) {
    const job = c.job, jn = job ? c.jname : '', mine = job && c.giver === who, where = c.giverName;
    const jobStep = mine ? { t: JL[job][0], r: [['Chalo, karte hain!', 'job'], ['Abhi nahi.', 'end']] } : job ? { t: 'Mere paas abhi kaam nahi. ' + where + ' ke paas jao, woh dhoond rahe the tumhe.', r: [['Theek hai.', 'end']] } : { t: 'Saare bade kaam ho gaye! Ab bas ghoomo, sawari uthao.', r: [['Wah!', 'end']] };
    const D = {
      0: [{ t: 'Arre beta! Aa gaye? ' + (mine ? 'Ek kaam hai tumhare liye.' : 'Sab theek?'), r: [[mine ? 'Batao Mausi.' : 'Koi kaam hai?', 1], ['Kanpur mein kya dekhun?', 2], ['Bas milne aaya tha.', 'end']] }, jobStep,
        { t: 'Phool Bagh aur Mall Road shaam ko achhe lagte hain. Ganga Barrage pe hawa khao. Map kholo aur kahin bhi chhuo, raasta ban jayega.', r: [['Aur paas mein?', 3], ['Shukriya Mausi.', 'end']] }, { t: 'Lal Bangla ki lanes mein sunehre samose chhupe hain. Havaldar ko ek khila do toh gussa thanda.', r: [['Yaad rakhunga.', 'end']] }],
      1: [{ t: 'Haan bhai, gaadi dikhao. ' + (mine ? 'Waise ek kaam bhi hai.' : ''), r: [['Gaadi theek kar do.', 'shop'], [mine ? 'Kaam batao.' : 'Koi kaam hai?', 1], ['Kaunsi gaadi tez hai?', 2], ['Phir aata hoon.', 'end']] }, jobStep,
        { t: 'Sedan sabse tez, par lane mein scooter hi raja hai. Bus mat lena, mudti hi nahi. Drift ke liye brake aur drift saath dabao.', r: [['Samajh gaya.', 'end']] }],
      2: [{ t: 'Aao aao. Naap lena hai ya ' + (mine ? 'kaam chahiye?' : 'bas gapshap?'), r: [[mine ? 'Kaam chahiye.' : 'Koi kaam hai?', 1], ['Mohalle ki khabar?', 2], ['Chalta hoon.', 'end']] }, jobStep,
        { t: 'Suna hai Jajmau wali pulia pe kal ek tempo ulat gaya, saare aaloo sadak pe. Aur haan, shaam ko GT Road pe havaldar zyada hote hain.', r: [['Achha!', 'end']] }],
      3: [{ t: 'Auto stand pe swagat. ' + (mine ? 'Bada kaam hai, karoge?' : 'Sawari uthani hai?'), r: [[mine ? 'Bada kaam batao.' : 'Bada kaam hai koi?', 1], ['Sawari uthani hai.', 'side11'], ['Dabba delivery?', 'side12'], ['Raasta batao.', 2]] }, jobStep,
        { t: 'Kanpur Central ke liye GT Road pakdo, seedha pashchim. Barrage ke liye Civil Lines se uttar. Raste mein neeli line ke peeche chalo.', r: [['Dhanyavaad Dada.', 'end']] }],
      4: [{ t: c.heat ? 'Tum! Idhar aao zara!' : 'Haan? Sab shaant hai na mohalle mein?', r: [['Ji, bilkul shaant.', 1], ['Chalaan kaise bachta hai?', 2], ['Namaste, chalta hoon.', 'end']] }, { t: 'Shaant hi rahe toh achha. Thele mat girana, logon ko dhakka mat dena. Seeti bajegi toh ruk jaana.', r: [['Ji sahab.', 'end']] },
        { t: 'Bachta nahi hai. Par nazar se door raho toh garmi apne aap utar jaati hai. Aur... samosa kisko pasand nahi?', r: [['Samajh gaya!', 'end']] }],
      5: [{ t: 'Aao bhaiya! Bimal Pan Palace mein swagat hai. Kya loge?', r: [['Dukaan dikhao.', 'shop'], ['Yahan naya hoon. Kya karun?', 1], ['Kahan ghoomun?', 2], ['Bas dekh raha tha.', 'end']] },
        { t: 'Pehle Mausi se milo, woh yahin khadi hain, kaam deti hain. Scooter tumhara bahar khada hai. Atak jao toh upar "?" dabao.', r: [['Theek hai!', 'end']] },
        { t: 'Lal Bangla Road se seedha jao toh GT Road milegi. Wahan se Ramadevi ek taraf, Kanpur Central doosri taraf. Poora sheher khula hai!', r: [['Wah, chalta hoon.', 'end']] }]
    };
    return { name: WHO[who], role: ROLE[who], steps: D[who] || D[5] };
  }
  const TIPS = ['Tap the map and touch any road: a blue line shows the way there.', 'Out of sight for a few seconds and the havaldar forgets you.', 'A golden samosa calms one angry constable.', 'Hold Brake and Drift together to slide round a corner.', 'Stuck? The round arrow button puts you back on the road.', 'Scooters fit in lanes that buses never will.', 'Mausi at Bimal Pan Palace always knows who has a job.', 'The whole of Kanpur is open: follow GT Road west to Kanpur Central.', 'Babloo at the garage mends a dented vehicle for a few rupees.'];
  window.KKTalk = { pick, JL, WHO, ROLE, dialog, TIPS, L };
})();
