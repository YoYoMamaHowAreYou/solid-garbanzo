document.addEventListener("DOMContentLoaded", () => {
  // --- DOM ELEMENTS ---
  const loginBtn = document.getElementById("loginBtn");
  const usernameInput = document.getElementById("usernameInput");
  const loginScreen = document.getElementById("auth-screen");
  const appScreen = document.getElementById("app");
  const messagesEl = document.getElementById("messages");
  const messageForm = document.getElementById("messageForm");
  const messageInput = document.getElementById("messageInput");
  const userListEl = document.getElementById("userList");
  const pollsEl = document.getElementById("polls");
  const bottlesEl = document.getElementById("bottles");
  const statusEl = document.getElementById("status");
  const currentUserEl = document.getElementById("currentUser");
  const pollQuestionInput = document.getElementById("pollQuestionInput");
  const createPollBtn = document.getElementById("createPollBtn");
  const addOptionBtn = document.getElementById("addOptionBtn");
  const pollOptionsContainer = document.getElementById("pollOptions");
  const pollExpirySelect = document.getElementById("pollExpiry");
  const bottleInput = document.getElementById("bottleInput");
  const sendBottleBtn = document.getElementById("sendBottleBtn");
  const adminAccess = document.getElementById("adminAccess");
  const adminPasswordInput = document.getElementById("adminPasswordInput");
  const adminLoginBtn = document.getElementById("adminLoginBtn");
  const adminError = document.getElementById("adminError");
  const adminPanel = document.getElementById("adminPanel");
  const clearChatBtn = document.getElementById("clearChatBtn");
  const clearPollsBtn = document.getElementById("clearPollsBtn");
  const clearBottlesBtn = document.getElementById("clearBottlesBtn");
  const kickAllBtn = document.getElementById("kickAllBtn");

  // --- STATE ---
  let username = "";
  let socket = null;
  let strikeCount = {};
  let lastBottleSent = {};
  let lastBottleReceived = {};
  let tempOptions = [];

  // --- CENSORING ---
  const bannedWords = ["ass","bitch","fuck","shit","cunt","damn","bastard"];
  const leetMap = { '4':'a','@':'a','3':'e','1':'i','!':'i','0':'o','$':'s','+':'t' };

  function normalize(msg){ 
    return msg.replace(/./g, c => leetMap[c.toLowerCase()] || c.toLowerCase()); 
  }

  function censorMessage(msg){
    let norm = normalize(msg);
    bannedWords.forEach(word=>{
      const regex = new RegExp(`\\b${word}\\b`, "gi");
      if(regex.test(norm)){
        strikeCount[username] = (strikeCount[username] || 0) + 1;
      }
      norm = norm.replace(regex, "***");
    });
    if(strikeCount[username] >= 3){
      alert("You have been banned for repeated cursing!");
      if(socket && socket.readyState===WebSocket.OPEN) socket.close();
      loginScreen.classList.remove("hidden");
      appScreen.classList.add("hidden");
      return "***BANNED***";
    }
    return norm;
  }

  // --- LOGIN ---
  loginBtn?.addEventListener("click", () => {
    username = usernameInput.value.trim();
    if(!username) return;
    loginScreen.classList.add("hidden");
    appScreen.classList.remove("hidden");
    currentUserEl.textContent = username;
    connectSocket();
  });

  // --- SOCKET ---
  function connectSocket(){
    socket = new WebSocket(`wss://low-tide.lowtide.workers.dev/ws?user=${username}`);
    socket.addEventListener("open", () => { statusEl.textContent = "online"; });
    socket.addEventListener("close", () => { statusEl.textContent = "offline"; });
    socket.addEventListener("message", e => {
      const data = JSON.parse(e.data);
      if(data.type === "message") appendMessage(data.user, data.text);
      if(data.type === "users") renderUsers(data.users);
      if(data.type === "polls") renderPolls(data.polls);
      if(data.type === "bottles") renderBottles(data.bottles);
    });
  }

  // --- CHAT ---
  messageForm?.addEventListener("submit", e => {
    e.preventDefault();
    if(!messageInput.value.trim()) return;
    let text = censorMessage(messageInput.value.trim());
    if(text === "***BANNED***") return;
    socket?.send(JSON.stringify({ type:"message", text }));
    messageInput.value = "";
  });

  function appendMessage(user, text){
    const div = document.createElement("div");
    div.className = "message";
    div.innerHTML = `<span class="user">${user}</span> ${text}`;
    messagesEl.appendChild(div);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  // --- USERS ---
  function renderUsers(users){
    userListEl.innerHTML = "";
    users.forEach(u => {
      const li = document.createElement("li");
      li.textContent = u;
      userListEl.appendChild(li);
    });
  }

  // --- POLLS ---
  addOptionBtn?.addEventListener("click", () => {
    const input = document.createElement("input");
    input.type = "text";
    input.placeholder = "Option";
    pollOptionsContainer.appendChild(input);
    tempOptions.push(input);
  });

  createPollBtn?.addEventListener("click", () => {
    const question = pollQuestionInput.value.trim();
    if(!question) return;
    const options = tempOptions.map(opt => opt.value.trim()).filter(o => o);
    if(options.length === 0) options.push("Yes", "No"); // default
    const expiry = parseInt(pollExpirySelect.value);
    socket?.send(JSON.stringify({ type:"createPoll", question, options, expiry, user: username }));
    pollQuestionInput.value = "";
    pollOptionsContainer.innerHTML = "";
    tempOptions = [];
  });

  function renderPolls(polls){
    pollsEl.innerHTML = "";
    polls.forEach(poll => {
      const div = document.createElement("div");
      div.className = "poll";
      div.innerHTML = `<strong>${poll.question}</strong>`;
      poll.options.forEach(opt => {
        const btn = document.createElement("button");
        btn.textContent = `${opt.text} (${opt.votes})`;
        btn.onclick = () => { if(poll.user !== username) votePoll(poll.id, opt.id); };
        div.appendChild(btn);
      });
      pollsEl.appendChild(div);
    });
  }

  function votePoll(pollId, optId){
    socket?.send(JSON.stringify({ type:"vote", pollId, optId }));
  }

  // --- BOTTLES ---
  sendBottleBtn?.addEventListener("click", () => {
    const now = Date.now();
    if(lastBottleSent[username] && now - lastBottleSent[username] < 24*60*60*1000){
      alert("You can only send one bottle every 24 hours!");
      return;
    }
    const text = bottleInput.value.trim();
    if(!text) return;
    socket?.send(JSON.stringify({ type:"bottle", text, user: username }));
    lastBottleSent[username] = now;
    bottleInput.value = "";
  });

  function renderBottles(bottles){
    bottlesEl.innerHTML = "";
    const now = Date.now();
    bottles.forEach(b => {
      if(b.user === username) return;
      if(lastBottleReceived[username] && now - lastBottleReceived[username] < 24*60*60*1000) return;
      lastBottleReceived[username] = now;
      const div = document.createElement("div");
      div.className = "bottle";
      div.textContent = b.text;
      bottlesEl.appendChild(div);
    });
  }

  // --- ADMIN ---
  const ADMIN_PASSWORD = "tideAdmin123";
  adminLoginBtn?.addEventListener("click", () => {
    if(adminPasswordInput.value === ADMIN_PASSWORD){
      adminPanel.classList.remove("hidden");
      adminAccess.classList.add("hidden");
      adminError.textContent = "";
    } else {
      adminError.textContent = "Incorrect password!";
    }
  });

  clearChatBtn?.addEventListener("click", () => { socket?.send(JSON.stringify({ type:"clearChat" })); });
  clearPollsBtn?.addEventListener("click", () => { socket?.send(JSON.stringify({ type:"clearPolls" })); });
  clearBottlesBtn?.addEventListener("click", () => { socket?.send(JSON.stringify({ type:"clearBottles" })); });
  kickAllBtn?.addEventListener("click", () => { socket?.send(JSON.stringify({ type:"kickAll" })); });

});
const ADMIN_PASSWORD = "tideAdmin123"; // set your password

const adminAccess = document.getElementById("adminAccess");
const adminPanel = document.getElementById("adminPanel");
const adminPasswordInput = document.getElementById("adminPasswordInput");
const adminLoginBtn = document.getElementById("adminLoginBtn");
const adminError = document.getElementById("adminError");

const clearChatBtn = document.getElementById("clearChatBtn");
const clearPollsBtn = document.getElementById("clearPollsBtn");
const clearBottlesBtn = document.getElementById("clearBottlesBtn");
const kickAllBtn = document.getElementById("kickAllBtn");

// LOGIN
adminLoginBtn.onclick = () => {
  if(adminPasswordInput.value === ADMIN_PASSWORD){
    adminPanel.classList.remove("hidden");
    adminAccess.classList.add("hidden");
    adminError.textContent = "";
  } else {
    adminError.textContent = "Incorrect password!";
  }
};

// ADMIN ACTIONS (example: send commands to backend)
clearChatBtn.onclick = () => socket?.send(JSON.stringify({ type:"clearChat" }));
clearPollsBtn.onclick = () => socket?.send(JSON.stringify({ type:"clearPolls" }));
clearBottlesBtn.onclick = () => socket?.send(JSON.stringify({ type:"clearBottles" }));
kickAllBtn.onclick = () => socket?.send(JSON.stringify({ type:"kickAll" }));
