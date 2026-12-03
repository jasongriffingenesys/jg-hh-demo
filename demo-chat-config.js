/* HealthHero UK demo: JG HealthHero Patient Assistant (GP booking, prescriptions and pharmacies, EAP counselling, crisis support). */
window.DEMO_CHAT_CONFIG = {
  environment: "prod-euw2",
  deploymentId: "a507b0a9-35d1-4520-87bd-1c87be1ec596",
  locale: "en-GB",

  brand: {
    name: "HealthHero",
    assistantName: "Assistant",
    initials: "HH",
    teamName: "HealthHero Wellbeing Team",
    logoUrl: "",
    colors: {
      primary: "#1C1C1C",
      primaryLight: "#3A3A3A",
      accent: "#F75E68",
      accentText: "#FFFFFF",
      background: "#F8F6F6"
    }
  },

  text: {
    launcher: "Chat with us",
    teaser: "Need to see a GP, collect a prescription or talk to someone? Chat to us.",
    fallbackGreeting: "Hi, I'm HealthHero's virtual assistant. I can help you book a GP appointment, collect a prescription, or get support with how you're feeling. What can I help with today?",
    helpTab: "Help topics",
    helpSearchPlaceholder: "Search help topics, e.g. \"prescription\""
  },

  greetingChips: ["Book a GP appointment", "Collect a prescription", "I'd like to talk to someone"],

  patterns: {
    handoff: "connecting you to (?:the )?(HealthHero Wellbeing Team)",
    smsSent: "text is on its way|(?:sent|texted) (?:you|that|it|the details)|text has been sent",
    endChat: "thanks for contacting healthhero",
    cantAnswer: "don't have an answer|(?:can't|cannot|not able to) (?:answer|help with)"
  },

  // The AVA's wording varies between conversations, so each rule matches a key phrase only. First match wins.
  suggestions: [
    { when: "what can i help(?: you)? with|how can i help", chips: ["Book a GP appointment", "Collect a prescription", "I'd like to talk to someone"] },
    { when: "safe right now\\s*\\?|are you safe", chips: ["Yes, I'm safe for now", "No, I'm not safe"] },
    { when: "common green pharmacy[\\s\\S]*kirk street|which (?:one|pharmacy)[^?]*\\?[\\s\\S]*(?:pharmac|text)", chips: ["Common Green Pharmacy please", "Kirk Street Pharmacy", "Waterside Pharmacy"] },
    { when: "pharmacies near|find (?:a |some )?pharmac|home postcode or", chips: ["Yes, use my home postcode", "Use a different postcode", "I'm at Common Green Pharmacy and they can't find my code"] },
    { when: "video or (?:a )?phone|phone or (?:a )?video", chips: ["Video please", "Phone please"] },
    { when: "(?:tomorrow|today|next hour)[\\s\\S]*(?:which|prefer|suit)", chips: ["The first one", "The second one", "The third one"] },
    { when: "in the chat or|chat (?:with (?:them|someone) )?here,? or|(?:arrang(?:e|ing)|have) a (?:phone )?call|or a phone call", chips: ["Here in the chat please", "A phone call please"] },
    { when: "connect you (?:to|with) (?:a member|someone)[^?]*\\?", chips: ["Yes please, here in the chat", "No thanks"] },
    { when: "morning, afternoon|as soon as possible suits|what time suits", chips: ["As soon as possible", "Morning", "Afternoon"] },
    { when: "what(?:'s| is)? ?(?:the best |your )?(?:mobile|phone) ?number|which (?:mobile )?number|number (?:would you like|to (?:send|reach|call))", chips: [] },
    { when: "ending in \\d{4}(?![\\s\\S]*anything else)", chips: ["Yes please, go ahead", "Use a different number", "No thanks"] },
    { when: "\\btext\\b[^.]*\\?|send (?:that|it|this|you)[^.]*\\?", chips: ["Yes please, text me", "No thanks"] },
    { when: "stress, anxiety|what(?:'s| has) been going on", chips: ["Work stress", "Anxiety", "Low mood", "Something else"] },
    { when: "phone, video or face|face-to-face", chips: ["Phone sessions", "Video sessions", "Face to face"] },
    { when: "shall i (?:book|go ahead|proceed)|like (?:me )?to proceed|is that (?:right|correct)|just to (?:check|confirm)|confirm (?:that|this)", chips: ["Yes, that's right", "No, I need to change something"] },
    { when: "anything else", chips: ["No, that's all thanks", "Book a GP appointment", "Collect a prescription"] }
  ],

  // Matches the HealthHero_Find_Nearby_Pharmacies mock data action (made-up pharmacies near Barry Allen's postcode, ML10 6GE).
  locations: {
    label: "PHARMACY",
    trigger: "\\bmiles?\\b|\\bnearest\\b",
    items: [
      { name: "Common Green Pharmacy", address: "18 Common Green, Strathaven ML10 6AF", distance: "0.3 miles",
        hours: "Mon to Fri 9am to 6pm, Sat 9am to 5pm, closed Sun", tags: ["Accepts SignatureRx"] },
      { name: "Kirk Street Pharmacy", address: "22 Kirk Street, Strathaven ML10 6BA", distance: "0.5 miles",
        hours: "Mon to Sat 9am to 5:30pm, closed Sun", tags: ["Accepts SignatureRx"] },
      { name: "Waterside Pharmacy", address: "5 Waterside Street, Strathaven ML10 6AW", distance: "0.7 miles",
        hours: "Mon to Fri 8:30am to 7pm, Sat 9am to 5pm, Sun 11am to 4pm", tags: ["Accepts SignatureRx", "Open Sundays"] }
    ]
  },

  // Built from the AVA's replies, which quote the references returned by the mock data actions.
  // Replies confirming a text was sent are skipped so the same card doesn't appear twice.
  cards: [
    function gpBooking(text, ui) {
      var ref = text.match(/\bHH-GP-\d+\b/);
      if (!ref || /on its way|i've (?:sent|texted)/i.test(text)) return null;
      var type = /\bphone\b/i.test(text) && !/\bvideo\b/i.test(text) ? "Phone" : "Video";
      var when = (text.match(/\b((?:today|tomorrow|within the next hour)[^.,]*?\d{1,2}(?::\d{2})?\s?[ap]m|within the next hour)/i) || [])[1] || "";
      return ui.card({
        label: "GP APPOINTMENT",
        pill: "Booked",
        title: type + " appointment" + (when ? ", " + when : ""),
        lines: ["Booking reference: " + ref[0]],
        steps: [
          { done: true, title: "Appointment booked", detail: ref[0] },
          type === "Video"
            ? { done: false, title: "Video link emailed to you", detail: "Check your junk folder if it hasn't arrived" }
            : { done: false, title: "Keep your phone nearby", detail: "Your GP will call the mobile number on your account" },
          { done: false, title: "Your GP calls you", detail: "Up to 15 minutes after the appointment time" }
        ],
        note: "If your symptoms get worse or become an emergency, call 999."
      });
    },

    function prescription(text, ui) {
      var code = text.match(/\bSRX-[A-Z0-9]{4}-[A-Z0-9]{4}\b/);
      if (!code || /on its way|i've (?:sent|texted)/i.test(text)) return null;
      var medicine = (text.match(/prescription for (.+?) is ready/i) || [])[1] || "Your medicine";
      return ui.card({
        label: "PRESCRIPTION",
        pill: "Ready to collect",
        title: medicine,
        lines: ["Prescription code: " + code[0]],
        steps: [
          { done: true, title: "Issued by your HealthHero GP", detail: "Sent electronically via SignatureRx" },
          { done: false, title: "Show your code at a pharmacy", detail: "Most UK pharmacies accept SignatureRx" },
          { done: false, title: "Pay the pharmacy for your medicine", detail: "NHS charges and exemptions don't apply" }
        ]
      });
    },

    function counsellingReferral(text, ui) {
      var ref = text.match(/\bEAP-\d+\b/);
      if (!ref || /on its way|i've (?:sent|texted)/i.test(text)) return null;
      var helpline = (text.match(/\b(0800|0808)\s?\d{3}\s?\d{4}\b/) || [])[0];
      var sessions = (text.match(/up to (\d+) (?:structured )?sessions/i) || [])[1];
      return ui.card({
        label: "COUNSELLING REFERRAL",
        pill: "Referred",
        title: "Employee Assistance Programme",
        lines: ["Referral reference: " + ref[0]].concat(sessions ? ["Up to " + sessions + " structured sessions"] : []),
        steps: [
          { done: true, title: "Referral created", detail: ref[0] },
          { done: false, title: "Your counsellor contacts you", detail: "Usually within 2 working days" },
          { done: false, title: "First session", detail: "Typically within 5 working days" }
        ],
        note: helpline ? "24/7 EAP helpline: " + helpline + ". Call any time, day or night." : "Your sessions are confidential. Your employer isn't told you've used the service."
      });
    },

    function callback(text, ui) {
      var ref = text.match(/\bCB-\d+\b/);
      if (!ref || /on its way|i've (?:sent|texted)/i.test(text)) return null;
      var number = (text.match(/\b(0\d{4}\s?\d{6}|\+44\s?\d{4}\s?\d{6})\b/) || [])[0];
      var asap = /as soon as possible|right away/i.test(text);
      return ui.card({
        label: "PHONE CALL ARRANGED",
        pill: asap ? "As soon as possible" : "Arranged",
        title: "HealthHero will call you",
        lines: (number ? ["Number: " + number] : []).concat(["Callback reference: " + ref[0]]),
        note: "If you're in immediate danger, call 999. Samaritans are free on 116 123, any time."
      });
    }
  ],

  // Barry Allen is treated as signed in to the site. Genesys stores these as participant data, which the agent script reads.
  customAttributes: {
    AVA_Patient_Name: "Barry Allen",
    AVA_Patient_DOB: "08/11/1986",
    AVA_Patient_Postcode: "ML10 6GE",
    AVA_Signed_In: "Yes"
  },

  // Predictive Engagement website tracking (Live Now). Page views are automatic; these add custom events.
  // Barry is identified only in a browser opened once with #mobile=+44..., so the number is never in this file.
  journey: {
    identity: { givenName: "Barry", familyName: "Allen" },
    scrollDepth: [50, 90],
    clickEvents: [
      { selector: "a[href*='/services/consult']", eventName: "clicked_gp_consultation" },
      { selector: "a[href*='/services/form-filled-prescription']", eventName: "clicked_prescriptions" },
      { selector: "a[href*='/services/mental-health']", eventName: "clicked_mental_health" },
      { selector: "a[href*='/services/eap']", eventName: "clicked_eap" }
    ],
    // Matched against the assistant's replies; texts confirming an SMS are skipped so events aren't recorded twice.
    chatEvents: [
      { when: "^(?![\\s\\S]*(?:on its way|i've (?:sent|texted)))[\\s\\S]*\\bHH-GP-\\d+", eventName: "chat_gp_appointment_booked" },
      { when: "^(?![\\s\\S]*(?:on its way|i've (?:sent|texted)))[\\s\\S]*\\bSRX-[A-Z0-9]{4}-[A-Z0-9]{4}\\b", eventName: "chat_prescription_found" },
      { when: "^(?![\\s\\S]*(?:on its way|i've (?:sent|texted)))[\\s\\S]*\\bEAP-\\d+", eventName: "chat_counselling_referral" },
      { when: "^(?![\\s\\S]*(?:on its way|i've (?:sent|texted)))[\\s\\S]*\\bCB-\\d+", eventName: "chat_callback_arranged" },
      { when: "samaritans|116 123", eventName: "chat_crisis_support_shown" }
    ]
  }
};
