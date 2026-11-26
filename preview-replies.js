/* Canned conversation for chat-preview.html only. Not loaded by the live site. Wording copied from JG HealthHero Patient Assistant 6.0. */
window.DEMO_CHAT_PREVIEW = {
  greeting: "Hi, I'm HealthHero's virtual assistant. I can help you book a GP appointment, collect a prescription, or get support with how you're feeling. What can I help with today?",
  script: [
    "Collect a prescription",
    "Barry",
    "Allen",
    "08/11/1986",
    "ML10 6GE",
    "Yes, use my home postcode",
    "Common Green Pharmacy please",
    "Yes please, go ahead",
    "No, that's all thanks"
  ],
  replies: [
    { when: "prescription", reply: "To help you collect your prescription, I'll just need to verify your details. May I have your first name, please?" },
    { when: "^barry$", reply: "Thank you, Barry. May I have your last name, please?" },
    { when: "allen", reply: "Thanks, Barry. Could you please let me know your date of birth?" },
    { when: "1986", reply: "Thank you, Barry. I'll now need your home postcode to find your HealthHero record." },
    { when: "ml10", reply: "Your prescription for Amoxicillin 500mg capsules (21 capsules) is ready to collect. It was issued today, and your prescription code is SRX-7Q4K-92LM. You can show this code at any UK pharmacy that accepts SignatureRx.\n\nWould you like me to find some pharmacies near you? If so, shall I use your home postcode, ML10 6GE, or would you prefer a different one?" },
    { when: "home postcode", reply: "Here are the nearest pharmacies to your home postcode:\n\n1. Common Green Pharmacy, 0.3 miles. Open Mon to Fri 9am to 6pm, Sat 9am to 5pm, closed Sun.\n2. Kirk Street Pharmacy, 0.5 miles. Open Mon to Sat 9am to 5:30pm, closed Sun.\n3. Waterside Pharmacy, 0.7 miles. Open Mon to Fri 8:30am to 7pm, Sat 9am to 5pm, Sun 11am to 4pm.\n\nWhich one would you like to use? I can then text you the pharmacy's details and your prescription code." },
    { when: "common green", reply: "I'll send the details for Common Green Pharmacy and your prescription code to your mobile number ending in 4689. Shall I go ahead with that?" },
    { when: "go ahead", reply: "Your text is on its way with the details for Common Green Pharmacy and your prescription code SRX-7Q4K-92LM. Is there anything else I can help you with?" },
    { when: "speak|person|someone|struggling", reply: "Thank you for telling me. You don't have to deal with this on your own. I'm connecting you to the HealthHero Wellbeing Team now.",
      agent: { name: "Priya", text: "Hi Barry, it's Priya from the HealthHero Wellbeing Team. I've read what you shared with our assistant. I'm here with you now. How are you feeling at the moment?" } },
    { when: "no|that's all", reply: "Thanks for contacting HealthHero. Take care of yourself." }
  ]
};
