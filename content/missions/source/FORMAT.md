Fields split by " | ", German = English split by " = ". One file per 10 missions in src/, run ./check.sh.
## A1-001 | title_de | scene | City | place_en      scene: flat train office bakery clinic bank heating post interview hallway street
N name | m/f | du/Sie | persona
S story
O opener de = en
G goal | pass_if | de = en   x3 (one tone goal, one concrete story detail; pass_if says what rambling lacks)
W emoji | der X = the x | PHO-netic | sentence de = en   x10, >=7 picturable
I picture prompt naming all 10 English words
P/p psychology title | text (main 2-3 sentences, small 1 sentence)   C/c culture same
T RULE | trigger de = en | snapped de = en | why | good de = en | bad de = en   x2
V voicemail tip   B wrong | right | reaction | why   X interruption
L note de = en | question | a; *b; c     R title | clause | *trap | clause
Y prompt | words | reference de = en
E label | template ___ = ___ | o = o; o = o; o = o
K english | chunk = en / chunk = en
No grammar terms. No repeated headword across all missions (heads.txt).
A npc_ask = en | npc_yes = en | npc_push = en | stem,stem; stem,stem     directly after EVERY G line. Stems lowercase, generous. Example must pass. Tone goal: content only.
H viewer = en | viewer = en | viewer = en | viewer = en     4 funny live-chat lines about the scene
From B2 on: psychology and culture facts must stand ALONE (they are shown in other missions too): no character names, no he/she/his/her.
