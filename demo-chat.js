/* Branded demo web chat on Genesys Cloud Web Messaging. Configure with window.DEMO_CHAT_CONFIG (demo-chat-config.js). */
(function () {
  "use strict";

  var config = window.DEMO_CHAT_CONFIG || {};
  var params = new URLSearchParams(window.location.search);
  var environment = params.get("environment") || config.environment || "prod-euw2";
  var deploymentId = params.get("deploymentId") || config.deploymentId;
  var locale = config.locale || "en-GB";

  var brandCfg = config.brand || {};
  var BRAND = brandCfg.name || "Support";
  var ASSISTANT = brandCfg.assistantName || "Assistant";
  var INITIALS = brandCfg.initials || BRAND.slice(0, 2).toUpperCase();
  var TEAM = brandCfg.teamName || BRAND + " team";
  var LOGO = brandCfg.logoUrl || "";

  var textCfg = config.text || {};
  var TEXT = {
    launcher: textCfg.launcher || "Chat with us",
    teaser: textCfg.teaser === undefined ? "Need a hand? Chat to us." : textCfg.teaser,
    teaserDelayMs: textCfg.teaserDelayMs === undefined ? 4000 : textCfg.teaserDelayMs,
    online: textCfg.online || "Online now",
    fallbackGreeting: textCfg.fallbackGreeting || "Hello, and thanks for contacting " + BRAND + ". How can I help you today?",
    helpTab: textCfg.helpTab || "Help topics",
    helpIntro: textCfg.helpIntro || "Quick answers to common questions. Can't find what you need? Chat to us any time.",
    helpSearch: textCfg.helpSearchPlaceholder || "Search help topics",
    footer: textCfg.footer === undefined ? "Powered by Genesys Cloud" : textCfg.footer
  };

  function rx(source, fallback) {
    if (source === null) return null;
    try { return new RegExp(source || fallback, "i"); } catch (err) { return new RegExp(fallback, "i"); }
  }

  var patternCfg = config.patterns || {};
  var PATTERNS = {
    handoff: rx(patternCfg.handoff, "(?:connecting|transferring) you (?:to|with) (?:the |a )?([^.!]+)"),
    smsSent: rx(patternCfg.smsSent, "sent (?:you )?a text|text (?:message )?(?:has been|is on its way)|i've texted"),
    endChat: rx(patternCfg.endChat, "have a (?:great|lovely|good) day"),
    cantAnswer: rx(patternCfg.cantAnswer, "(?:can't|cannot|not able to) (?:answer|help with)")
  };
  var SMS_CONFIRM = patternCfg.smsConfirmation || "\u2713 Text message sent to your mobile";

  var SUGGESTIONS = (config.suggestions || []).map(function (s) {
    return { when: rx(s.when, "$^"), chips: s.chips || [] };
  });
  var GREETING_CHIPS = config.greetingChips || [];

  var LOCATIONS = config.locations || null;
  var track = function () {};

  var state = {
    ready: false,
    started: false,
    agentName: null,
    seen: {},
    pendingEcho: [],
    lastUserText: "",
    typingTimer: null,
    ended: false
  };

  // ---------- DOM ----------
  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  var root = el("div");
  root.id = "dwc-root";
  var colours = brandCfg.colors || {};
  [["primary", "--dwc-primary"], ["primaryLight", "--dwc-primary-2"], ["accent", "--dwc-accent"],
   ["accentText", "--dwc-accent-text"], ["background", "--dwc-bg"], ["success", "--dwc-success"]].forEach(function (pair) {
    if (colours[pair[0]]) root.style.setProperty(pair[1], colours[pair[0]]);
  });
  if (brandCfg.font) root.style.setProperty("--dwc-font", brandCfg.font);

  function brandMark(className) {
    var mark = el("span", className);
    if (LOGO) {
      var img = el("img");
      img.src = LOGO;
      img.alt = "";
      mark.appendChild(img);
    } else {
      mark.textContent = INITIALS;
    }
    return mark;
  }

  var teaser = el("div", "dwc-hidden", TEXT.teaser);
  teaser.id = "dwc-teaser";

  var launcher = el("button");
  launcher.id = "dwc-launcher";
  launcher.setAttribute("aria-label", "Chat with " + BRAND);
  launcher.appendChild(brandMark("dwc-launcher-icon"));
  launcher.appendChild(el("span", null, TEXT.launcher));

  var panel = el("section", "dwc-closed");
  panel.id = "dwc-panel";
  panel.setAttribute("aria-label", BRAND + " chat");

  var header = el("div", "dwc-header");
  var headerAvatar = brandMark("dwc-header-avatar");
  var headerText = el("div", "dwc-header-text");
  var brand = el("div", "dwc-brand");
  var status = el("div", "dwc-status", TEXT.online);
  headerText.appendChild(brand);
  headerText.appendChild(status);
  var minimise = el("button", null, "\u2013");
  minimise.setAttribute("aria-label", "Minimise chat");
  header.appendChild(headerAvatar);
  header.appendChild(headerText);
  header.appendChild(minimise);

  function setBotHeader() {
    headerAvatar.className = "dwc-header-avatar";
    headerAvatar.textContent = "";
    if (LOGO) headerAvatar.appendChild(brandMark("dwc-logo-inline").firstChild);
    else headerAvatar.textContent = INITIALS;
    brand.textContent = "";
    brand.appendChild(el("span", null, BRAND));
    brand.appendChild(document.createTextNode(" " + ASSISTANT));
    status.textContent = TEXT.online;
  }
  setBotHeader();

  var tabs = el("div", "dwc-tabs");
  var chatTab = el("button", "dwc-tab dwc-active", "Chat");
  var helpTab = el("button", "dwc-tab", TEXT.helpTab);
  chatTab.type = helpTab.type = "button";
  tabs.appendChild(chatTab);
  tabs.appendChild(helpTab);

  var chatView = el("div", "dwc-view");
  var helpView = el("div", "dwc-view dwc-help dwc-hidden-view");

  var banner = el("div", "dwc-banner");
  var log = el("div", "dwc-log");
  log.setAttribute("aria-live", "polite");
  var chips = el("div", "dwc-chips");

  var composer = el("form", "dwc-composer");
  var input = el("textarea");
  input.rows = 1;
  input.placeholder = "Type your message\u2026";
  input.setAttribute("aria-label", "Message");
  var send = el("button", null, "\u27A4");
  send.type = "submit";
  send.setAttribute("aria-label", "Send");
  composer.appendChild(input);
  composer.appendChild(send);

  var ended = el("div", "dwc-ended");
  var restart = el("button", null, "Start a new chat");
  ended.appendChild(el("div", "dwc-name", "This chat has ended."));
  ended.appendChild(restart);

  chatView.appendChild(banner);
  chatView.appendChild(log);
  chatView.appendChild(chips);
  chatView.appendChild(composer);
  chatView.appendChild(ended);

  panel.appendChild(header);
  panel.appendChild(el("div", "dwc-stripe"));
  panel.appendChild(tabs);
  panel.appendChild(chatView);
  panel.appendChild(helpView);
  if (TEXT.footer) panel.appendChild(el("div", "dwc-footer", TEXT.footer));

  if (TEXT.teaser) root.appendChild(teaser);
  root.appendChild(launcher);
  root.appendChild(panel);
  document.body.appendChild(root);

  // ---------- Rendering ----------
  function timeLabel(iso) {
    var d = iso ? new Date(iso) : new Date();
    return d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  }

  function scrollDown() {
    log.scrollTop = log.scrollHeight;
  }

  function initials(name) {
    return (name || INITIALS).split(/\s+/).map(function (p) { return p.charAt(0); }).join("").slice(0, 2).toUpperCase();
  }

  function addRow(who, text, opts) {
    opts = opts || {};
    var row = el("div", "dwc-row " + (who === "me" ? "dwc-me" : "dwc-them"));
    var stack = el("div", "dwc-stack");
    if (who !== "me") {
      row.appendChild(opts.human ? el("div", "dwc-avatar dwc-human", initials(opts.name)) : brandMark("dwc-avatar"));
      stack.appendChild(el("div", "dwc-name", opts.human ? (opts.name || TEAM) : BRAND + " " + ASSISTANT));
    }
    if (text) stack.appendChild(el("div", "dwc-bubble", text));
    (opts.extras || []).forEach(function (node) { stack.appendChild(node); });
    stack.appendChild(el("div", "dwc-time", timeLabel(opts.time)));
    row.appendChild(stack);
    hideTyping();
    log.appendChild(row);
    scrollDown();
    // A card can be taller than the chat area, so keep the start of the message in view.
    var overflow = row.getBoundingClientRect().top - log.getBoundingClientRect().top;
    if (overflow < 0) log.scrollTop += overflow - 8;
    return row;
  }

  function addSystem(text, success) {
    hideTyping();
    log.appendChild(el("div", "dwc-system" + (success ? " dwc-success" : ""), text));
    scrollDown();
  }

  var typingRow = null;
  function showTyping() {
    if (typingRow) return;
    typingRow = el("div", "dwc-row dwc-them");
    typingRow.appendChild(state.agentName ? el("div", "dwc-avatar dwc-human", initials(state.agentName)) : brandMark("dwc-avatar"));
    var dots = el("div", "dwc-typing");
    dots.appendChild(el("i"));
    dots.appendChild(el("i"));
    dots.appendChild(el("i"));
    typingRow.appendChild(dots);
    log.appendChild(typingRow);
    scrollDown();
    clearTimeout(state.typingTimer);
    state.typingTimer = setTimeout(hideTyping, 15000);
  }

  function hideTyping() {
    if (typingRow && typingRow.parentNode) typingRow.parentNode.removeChild(typingRow);
    typingRow = null;
  }

  function setChips(list) {
    chips.textContent = "";
    (list || []).forEach(function (item) {
      var label = typeof item === "string" ? item : item.label;
      var chip = el("button", "dwc-chip", label);
      chip.type = "button";
      chip.addEventListener("click", function () {
        track("chat_button_clicked", { label: label });
        if (typeof item === "string") sendText(item);
        else if (item.action) item.action();
        else sendText(item.send || label);
      });
      chips.appendChild(chip);
    });
  }

  // ---------- Help topics ----------
  var HELP_CHIP = { label: "Browse " + TEXT.helpTab.toLowerCase(), action: function () { showView("help"); } };

  function showView(name) {
    var help = name === "help";
    helpView.className = "dwc-view dwc-help" + (help ? "" : " dwc-hidden-view");
    chatView.className = "dwc-view" + (help ? " dwc-hidden-view" : "");
    helpTab.className = "dwc-tab" + (help ? " dwc-active" : "");
    chatTab.className = "dwc-tab" + (help ? "" : " dwc-active");
    if (help) {
      helpSearch.focus();
      track("help_topics_opened");
    }
    else setTimeout(function () { input.focus(); }, 50);
  }

  function askInChat(text) {
    showView("chat");
    if (state.ended) {
      state.queued = text;
      transport.clear(resetUi);
    } else if (state.botHasSpoken) {
      sendText(text);
    } else {
      state.queued = text;
      startConversation();
    }
  }

  var helpSearch = el("input", "dwc-help-search");
  helpSearch.type = "search";
  helpSearch.placeholder = TEXT.helpSearch;
  helpSearch.setAttribute("aria-label", TEXT.helpSearch);
  var helpList = el("div", "dwc-help-list");
  var helpEmpty = el("div", "dwc-help-empty", "No help topics match that. Try different words, or chat to us.");
  var helpEmptyChat = el("button", "dwc-chip", "Chat to us");
  helpEmptyChat.type = "button";
  helpEmptyChat.addEventListener("click", function () { showView("chat"); startConversation(); });
  helpEmpty.appendChild(el("br"));
  helpEmpty.appendChild(helpEmptyChat);
  helpView.appendChild(el("div", "dwc-help-intro", TEXT.helpIntro));
  helpView.appendChild(helpSearch);
  helpView.appendChild(helpList);
  helpView.appendChild(helpEmpty);

  function faqItem(faq) {
    var item = el("div", "dwc-faq");
    var q = el("button", "dwc-faq-q", faq.title);
    q.type = "button";
    q.setAttribute("aria-expanded", "false");
    var a = el("div", "dwc-faq-a");
    if (faq.intro) a.appendChild(el("p", null, faq.intro));
    if (faq.steps && faq.steps.length) {
      var ol = el("ol");
      faq.steps.forEach(function (s) { ol.appendChild(el("li", null, s)); });
      a.appendChild(ol);
    }
    if (faq.points && faq.points.length) {
      var ul = el("ul");
      faq.points.forEach(function (s) { ul.appendChild(el("li", null, s)); });
      a.appendChild(ul);
    }
    var cta = el("button", "dwc-faq-cta", faq.chat ? "Chat to us about this \u2192" : "Still need help? Chat to us \u2192");
    cta.type = "button";
    cta.addEventListener("click", function () {
      if (faq.chat) askInChat(faq.chat);
      else { showView("chat"); startConversation(); }
    });
    a.appendChild(cta);
    q.addEventListener("click", function () {
      var open = item.className.indexOf("dwc-open") === -1;
      item.className = "dwc-faq" + (open ? " dwc-open" : "");
      q.setAttribute("aria-expanded", String(open));
      if (open) track("help_topic_viewed", { topic: faq.title });
    });
    item.appendChild(q);
    item.appendChild(a);
    item._search = (faq.title + " " + (faq.phrases || []).join(" ") + " " + (faq.intro || "") + " " +
      (faq.steps || []).join(" ") + " " + (faq.points || []).join(" ")).toLowerCase();
    return item;
  }

  var faqNodes = [];
  var groupNodes = {};
  (window.DEMO_CHAT_FAQS || []).forEach(function (faq) {
    var group = faq.group || "General";
    if (!groupNodes[group]) {
      var g = el("div", "dwc-help-group");
      g.appendChild(el("div", "dwc-help-group-title", group));
      groupNodes[group] = g;
      helpList.appendChild(g);
    }
    var node = faqItem(faq);
    faqNodes.push({ node: node, group: group });
    groupNodes[group].appendChild(node);
  });
  if (!faqNodes.length) tabs.style.display = "none";

  helpSearch.addEventListener("input", function () {
    var words = helpSearch.value.toLowerCase().split(/\s+/).filter(Boolean);
    var visibleByGroup = {};
    faqNodes.forEach(function (f) {
      var show = words.every(function (w) { return f.node._search.indexOf(w) !== -1; });
      f.node.style.display = show ? "" : "none";
      if (show) visibleByGroup[f.group] = true;
    });
    Object.keys(groupNodes).forEach(function (g) {
      groupNodes[g].style.display = visibleByGroup[g] ? "" : "none";
    });
    helpEmpty.style.display = Object.keys(visibleByGroup).length ? "none" : "block";
  });

  chatTab.addEventListener("click", function () { showView("chat"); startConversation(); });
  helpTab.addEventListener("click", function () { showView("help"); });

  function showBanner(text, connected) {
    banner.textContent = "";
    banner.className = "dwc-banner dwc-show" + (connected ? " dwc-connected" : "");
    if (!connected) banner.appendChild(el("span", "dwc-spinner"));
    banner.appendChild(el("span", null, text));
  }

  // ---------- Cards ----------
  function mapsLink(query) {
    return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(query);
  }

  // Generic card: { label, pill, title, lines: [], tags: [{text, match}], steps: [{done, title, detail}], note, links: [{text, href}] }
  function card(spec) {
    var c = el("div", "dwc-card");
    var head = el("div", "dwc-card-head");
    head.appendChild(el("span", null, spec.label || ""));
    if (spec.pill) head.appendChild(el("span", "dwc-pill", spec.pill));
    c.appendChild(head);
    var hasBody = spec.title || (spec.lines && spec.lines.length) || (spec.tags && spec.tags.length) || (spec.steps && spec.steps.length) || spec.note;
    if (hasBody) {
      var body = el("div", "dwc-card-body");
      if (spec.title) body.appendChild(el("div", "dwc-card-title", spec.title));
      (spec.lines || []).forEach(function (l) { body.appendChild(el("div", "dwc-card-line", l)); });
      if (spec.tags && spec.tags.length) {
        var tags = el("div", "dwc-tags");
        spec.tags.forEach(function (t) {
          var tag = typeof t === "string" ? { text: t } : t;
          tags.appendChild(el("span", "dwc-tag" + (tag.match ? " dwc-match" : ""), tag.text));
        });
        body.appendChild(tags);
      }
      if (spec.steps && spec.steps.length) {
        var steps = el("div", "dwc-steps");
        spec.steps.forEach(function (s) {
          var row = el("div", "dwc-step");
          row.appendChild(el("div", "dwc-dot " + (s.done ? "dwc-done" : "dwc-wait"), s.done ? "\u2713" : "\u2026"));
          var t = el("div", "dwc-step-text");
          t.appendChild(el("strong", null, s.title));
          if (s.detail) t.appendChild(el("span", null, s.detail));
          row.appendChild(t);
          steps.appendChild(row);
        });
        body.appendChild(steps);
      }
      if (spec.note) body.appendChild(el("div", "dwc-note", spec.note));
      c.appendChild(body);
    }
    if (spec.links && spec.links.length) {
      var actions = el("div", "dwc-card-actions");
      spec.links.forEach(function (l) {
        var a = el("a", null, l.text);
        a.href = l.href;
        a.target = "_blank";
        a.rel = "noopener";
        actions.appendChild(a);
      });
      c.appendChild(actions);
    }
    return c;
  }

  var ui = { el: el, card: card, mapsLink: mapsLink, state: state };

  function wantedTag() {
    var hints = (LOCATIONS && LOCATIONS.tagHints) || {};
    var t = state.lastUserText + " " + (state.serviceHint || "");
    var found = null;
    Object.keys(hints).some(function (tag) {
      if (rx(hints[tag], "$^").test(t)) { found = tag.toLowerCase(); return true; }
      return false;
    });
    return found;
  }

  function locationCards(text) {
    if (!LOCATIONS || !LOCATIONS.items) return [];
    if (!rx(LOCATIONS.trigger, "\\bmiles?\\b|\\bnearest\\b|\\bkm\\b").test(text)) return [];
    if (LOCATIONS.exclude && rx(LOCATIONS.exclude, "$^").test(text)) return [];
    var wanted = wantedTag();
    var cards = [];
    LOCATIONS.items.forEach(function (loc) {
      if (text.indexOf(loc.name) === -1) return;
      var lines = [];
      if (loc.address) lines.push("\uD83D\uDCCD " + loc.address);
      if (loc.hours) lines.push("\uD83D\uDD52 " + loc.hours);
      if (loc.phone) lines.push("\uD83D\uDCDE " + loc.phone);
      cards.push(card({
        label: LOCATIONS.label || "LOCATION",
        pill: loc.distance ? loc.distance + " away" : "",
        title: loc.name,
        lines: lines,
        tags: (loc.tags || []).map(function (t) { return { text: t, match: wanted && t.toLowerCase().indexOf(wanted) !== -1 }; }),
        links: [{ text: "Get directions", href: mapsLink(loc.name + ", " + (loc.address || "")) }]
      }));
    });
    return cards;
  }

  function cardsFor(text) {
    var extras = [];
    (config.cards || []).some(function (builder) {
      var out;
      try { out = builder(text, ui); } catch (err) { out = null; }
      if (!out) return false;
      (Array.isArray(out) ? out : [out]).forEach(function (n) { extras.push(n); });
      return true;
    });
    if (!extras.length) extras = locationCards(text);
    return extras;
  }

  // ---------- Suggested replies ----------
  function suggestionsFor(text) {
    for (var i = 0; i < SUGGESTIONS.length; i++) {
      if (SUGGESTIONS[i].when.test(text)) return SUGGESTIONS[i].chips.slice();
    }
    return [];
  }

  // ---------- Incoming messages ----------
  function handleOutbound(msg) {
    var text = msg.text || "";
    var human = msg.originatingEntity === "Human";
    var name = (msg.channel && msg.channel.from && msg.channel.from.nickname) || null;
    var time = msg.channel && msg.channel.time;

    (msg.events || []).forEach(function (ev) {
      if (ev.eventType === "Typing") showTyping();
      if (ev.eventType === "Presence" && ev.presence && ev.presence.type === "Disconnect") endChat();
    });

    if (human && !state.agentName) {
      state.agentName = name || TEAM;
      headerAvatar.textContent = initials(state.agentName);
      headerAvatar.className = "dwc-header-avatar dwc-human";
      brand.textContent = "";
      brand.appendChild(document.createTextNode(state.agentName + " "));
      brand.appendChild(el("span", null, "\u00B7 " + BRAND));
      status.textContent = TEAM;
      showBanner("You're now chatting with " + state.agentName + " from the " + TEAM, true);
      addSystem(state.agentName + " has joined the chat");
      track("chat_agent_joined");
    }

    var quick = (msg.content || [])
      .filter(function (c) { return c.contentType === "QuickReply" && c.quickReply; })
      .map(function (c) { return c.quickReply.text; });

    if (!text && !quick.length) return;

    var extras = !human && text ? cardsFor(text) : [];
    if (text || extras.length) addRow("them", text, { human: human, name: name, time: time, extras: extras });

    if (!human && PATTERNS.smsSent && PATTERNS.smsSent.test(text)) {
      addSystem(SMS_CONFIRM, true);
      track("chat_sms_sent");
    }

    (config.journey && config.journey.chatEvents || []).forEach(function (rule) {
      if (!human && rx(rule.when, "$^").test(text)) track(rule.eventName);
    });

    var handoff = !human && PATTERNS.handoff && PATTERNS.handoff.exec(text);
    if (handoff) {
      var target = (handoff[1] || "").replace(/^the /i, "").trim();
      track("chat_handed_to_team", { team: target || TEAM });
      showBanner("Connecting you to " + (target ? "the " + target : "the " + TEAM) + "\u2026");
      status.textContent = "Connecting you to a member of the " + TEAM;
    }

    var suggestions = quick.length ? quick : (human ? [] : suggestionsFor(text));
    if (!human && faqNodes.length && PATTERNS.cantAnswer && PATTERNS.cantAnswer.test(text)) suggestions = suggestions.concat([HELP_CHIP]);
    setChips(suggestions);
    if (PATTERNS.endChat && PATTERNS.endChat.test(text)) endChat();

    if (!human && text && !state.botHasSpoken) {
      state.botHasSpoken = true;
      if (state.queued) {
        var queued = state.queued;
        state.queued = null;
        setTimeout(function () { sendText(queued); }, 600);
      }
    }
  }

  function handleInbound(msg) {
    var text = msg.text || "";
    if (!text) return;
    var i = state.pendingEcho.indexOf(text);
    if (i !== -1) {
      state.pendingEcho.splice(i, 1);
      return;
    }
    addRow("me", text, { time: msg.channel && msg.channel.time });
  }

  function handleMessages(messages, restoring) {
    (messages || [])
      .slice()
      .sort(function (a, b) {
        var ta = a.channel && a.channel.time ? Date.parse(a.channel.time) : 0;
        var tb = b.channel && b.channel.time ? Date.parse(b.channel.time) : 0;
        return ta - tb;
      })
      .forEach(function (msg) {
        if (msg.id && state.seen[msg.id]) return;
        if (msg.id) state.seen[msg.id] = true;
        if (msg.direction === "Inbound") {
          if (restoring) addRow("me", msg.text || "", { time: msg.channel && msg.channel.time });
          else handleInbound(msg);
        } else {
          handleOutbound(msg);
        }
      });
  }

  function endChat() {
    if (state.ended) return;
    state.ended = true;
    track("chat_ended");
    hideTyping();
    setChips([]);
    composer.style.display = "none";
    ended.className = "dwc-ended dwc-show";
    status.textContent = "Chat ended";
  }

  // ---------- Sending ----------
  function sendText(text) {
    text = (text || "").trim();
    if (!text || !state.ready || state.ended) return;
    state.lastUserText = text;
    if (LOCATIONS && LOCATIONS.tagHints && wantedTag()) state.serviceHint = text;
    state.pendingEcho.push(text);
    addRow("me", text);
    setChips([]);
    showTyping();
    transport.send(text, function () {
      hideTyping();
      addSystem("Sorry, that message didn't send. Please try again.");
    });
  }

  composer.addEventListener("submit", function (e) {
    e.preventDefault();
    var text = input.value;
    input.value = "";
    input.style.height = "";
    sendText(text);
  });

  input.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      composer.requestSubmit ? composer.requestSubmit() : composer.dispatchEvent(new Event("submit"));
    } else if (state.ready) {
      transport.typing();
    }
  });

  input.addEventListener("input", function () {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 110) + "px";
  });

  // ---------- Open, close, restart ----------
  function startConversation() {
    if (state.started || !state.ready) return;
    state.started = true;
    showTyping();
    transport.start();
    setTimeout(function () {
      if (log.querySelector(".dwc-them")) return;
      hideTyping();
      state.botHasSpoken = true;
      if (state.queued) {
        var queued = state.queued;
        state.queued = null;
        sendText(queued);
        return;
      }
      addRow("them", TEXT.fallbackGreeting);
      setChips(GREETING_CHIPS);
    }, 6000);
  }

  function openPanel() {
    if (panel.className !== "") track("chat_opened");
    panel.className = "";
    launcher.className = "dwc-hidden";
    teaser.className = "dwc-hidden";
    setTimeout(function () { input.focus(); }, 200);
    startConversation();
  }

  function closePanel() {
    panel.className = "dwc-closed";
    launcher.className = "";
  }

  launcher.addEventListener("click", openPanel);
  minimise.addEventListener("click", closePanel);
  window.DemoChat = { open: openPanel, close: closePanel, send: function (t) { sendText(t); }, help: function () { openPanel(); showView("help"); } };

  restart.addEventListener("click", function () {
    transport.clear(resetUi);
  });

  function resetUi() {
    log.textContent = "";
    setChips([]);
    banner.className = "dwc-banner";
    composer.style.display = "";
    ended.className = "dwc-ended";
    setBotHeader();
    state.agentName = null;
    state.ended = false;
    state.started = false;
    state.botHasSpoken = false;
    state.seen = {};
    state.pendingEcho = [];
    startConversation();
  }

  // ---------- Connection to Genesys Cloud ----------
  var transport = { start: function () {}, send: function () {}, typing: function () {}, clear: function (done) { done(); } };

  if (!deploymentId || /REPLACE/.test(deploymentId)) {
    addSystem("Chat isn't configured yet: add the Messenger deployment ID to demo-chat-config.js.");
    return;
  }

  if (config.transport === "messenger") transport = messengerTransport();
  else transport = guestTransport();
  if (config.journey) setupJourney(config.journey);

  if (TEXT.teaser) {
    setTimeout(function () { if (panel.className !== "") teaser.className = ""; }, TEXT.teaserDelayMs);
    teaser.addEventListener("click", openPanel);
  }

  // Genesys Web Messaging Guest API over a WebSocket. Works with any Messenger deployment.
  function guestTransport() {
    var DOMAINS = {
      "prod": "mypurecloud.com", "prod-euw1": "mypurecloud.ie", "prod-euw2": "euw2.pure.cloud", "prod-euc1": "mypurecloud.de",
      "prod-euc2": "euc2.pure.cloud", "prod-usw2": "usw2.pure.cloud", "prod-use2": "use2.us-gov-pure.cloud", "prod-cac1": "cac1.pure.cloud",
      "prod-apse2": "mypurecloud.com.au", "prod-apne1": "mypurecloud.jp", "prod-apne2": "apne2.pure.cloud", "prod-aps1": "aps1.pure.cloud",
      "prod-sae1": "sae1.pure.cloud", "prod-mec1": "mec1.pure.cloud"
    };
    var PING = "__dwc_keepalive__";
    var host = config.webMessagingHost || "webmessaging." + (DOMAINS[environment] || "euw2.pure.cloud");
    var ws = null;
    var token = newToken();
    var connected = false;
    var closingOnPurpose = false;
    var backlog = [];
    var pingTimer = null;
    var lastTyping = 0;
    var retries = 0;
    var attributesSent = false;

    function newToken() {
      if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
      return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
        var r = Math.random() * 16 | 0;
        return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
      });
    }

    function raw(payload) {
      if (connected && ws && ws.readyState === 1) ws.send(JSON.stringify(payload));
      else backlog.push(payload);
    }

    function onMessage(message) {
      if (!attributesSent && config.customAttributes) {
        message.channel = { metadata: { customAttributes: config.customAttributes } };
        attributesSent = true;
      }
      raw({ action: "onMessage", token: token, message: message });
    }

    function connect() {
      closingOnPurpose = false;
      ws = new WebSocket("wss://" + host + "/v1?deploymentId=" + encodeURIComponent(deploymentId));
      ws.onopen = function () {
        ws.send(JSON.stringify({ action: "configureSession", deploymentId: deploymentId, token: token }));
      };
      ws.onmessage = function (e) {
        var m;
        try { m = JSON.parse(e.data); } catch (err) { return; }
        handle(m);
      };
      ws.onclose = function () {
        connected = false;
        clearInterval(pingTimer);
        if (closingOnPurpose || state.ended) return;
        status.textContent = "Reconnecting\u2026";
        retries += 1;
        if (retries <= 5) setTimeout(connect, Math.min(1000 * retries, 5000));
        else addSystem("Sorry, the chat has lost its connection. Please refresh the page.");
      };
    }

    function handle(m) {
      var body = m.body || {};
      if (m.class === "SessionResponse") {
        connected = true;
        retries = 0;
        state.ready = true;
        status.textContent = state.agentName ? TEAM : TEXT.online;
        var pending = backlog;
        backlog = [];
        pending.forEach(function (p) { ws.send(JSON.stringify(p)); });
        clearInterval(pingTimer);
        pingTimer = setInterval(function () {
          raw({ action: "echo", token: token, message: { type: "Text", text: PING } });
        }, 60000);
        if (body.readOnly) endChat();
        else if (panel.className === "") startConversation();
        return;
      }
      if (m.class === "StructuredMessage") {
        if (body.text === PING) return;
        handleMessages([body], false);
        return;
      }
      if (m.class === "SessionExpiredEvent" || m.class === "SessionClearedEvent" || m.class === "ConnectionClosedEvent") {
        endChat();
        return;
      }
      if (m.type === "response" && m.code >= 400) {
        var detail = typeof body === "string" ? body : (body.message || "");
        if (/presence/i.test(detail)) return;
        hideTyping();
        if (!connected) addSystem("Sorry, the chat couldn't connect (" + (detail || "error " + m.code) + ").");
        else addSystem("Sorry, something went wrong with that message. Please try again.");
      }
    }

    connect();

    return {
      start: function () {
        onMessage({ type: "Event", events: [{ eventType: "Presence", presence: { type: "Join" } }] });
      },
      send: function (text) {
        onMessage({ type: "Text", text: text });
      },
      typing: function () {
        if (Date.now() - lastTyping < 5000) return;
        lastTyping = Date.now();
        onMessage({ type: "Event", events: [{ eventType: "Typing", typing: { type: "On" } }] });
      },
      clear: function (done) {
        closingOnPurpose = true;
        connected = false;
        state.ready = false;
        attributesSent = false;
        clearInterval(pingTimer);
        backlog = [];
        if (ws) ws.close();
        token = newToken();
        done();
        connect();
      }
    };
  }

  // Genesys Messenger JavaScript SDK in headless mode. Used by the offline preview's stand-in.
  function messengerTransport() {
    if (!window.Genesys) loadMessenger();
    var G = window.Genesys;
    G("subscribe", "MessagingService.ready", function () {
      state.ready = true;
      if (panel.className === "") startConversation();
    });
    G("subscribe", "MessagingService.restored", function (e) {
      var msgs = (e && e.data && e.data.messages) || [];
      if (msgs.length) {
        state.started = true;
        handleMessages(msgs, true);
      }
    });
    G("subscribe", "MessagingService.messagesReceived", function (e) {
      handleMessages((e && e.data && e.data.messages) || [], false);
    });
    G("subscribe", "MessagingService.typingReceived", showTyping);
    G("subscribe", "MessagingService.typingTimeout", hideTyping);
    G("subscribe", "MessagingService.conversationDisconnected", endChat);
    G("subscribe", "MessagingService.readOnlyConversation", endChat);
    G("subscribe", "MessagingService.offline", function () { status.textContent = "Reconnecting\u2026"; });
    G("subscribe", "MessagingService.reconnected", function () { status.textContent = state.agentName ? TEAM : TEXT.online; });
    G("subscribe", "MessagingService.error", function () {
      hideTyping();
      addSystem("Sorry, something went wrong with the chat. Please try again.");
    });
    return {
      start: function () { G("command", "MessagingService.startConversation", {}, function () {}, function () {}); },
      send: function (text, fail) { G("command", "MessagingService.sendMessage", { message: text }, function () {}, fail); },
      typing: function () { G("command", "MessagingService.sendTyping"); },
      clear: function (done) { G("command", "MessagingService.clearConversation", {}, done, done); }
    };
  }

  // Predictive Engagement website tracking through the Messenger SDK's Journey plugin. Chat stays on the
  // transport above; page views are recorded automatically once the deployment has website tracking turned on.
  // The Messenger configuration's UI must be off so Genesys doesn't add its own launcher.
  function setupJourney(journey) {
    // Read before the Messenger SDK loads, so the first tracked page view never includes the #mobile= link.
    var who = journeyIdentity(journey.identity);
    if (!window.Genesys) loadMessenger();
    var G = window.Genesys;
    G("subscribe", "Journey.ready", function () {
      if (who) {
        G("command", "Journey.identify", {
          externalId: who.externalId,
          customAttributes: who.traits,
          traitsMapper: Object.keys(who.traits).map(function (k) { return { fieldName: k }; })
        });
      }
      if (journey.scrollDepth) {
        G("command", "Journey.trackScrollDepth", {
          scrollDepthEvents: journey.scrollDepth.map(function (p) { return { eventName: "scrolled_" + p + "_percent", percentage: p }; })
        });
      }
      if (journey.clickEvents) G("command", "Journey.trackClickEvents", { clickEvents: journey.clickEvents });
    });
    track = function (eventName, attributes) {
      G("subscribe", "Journey.ready", function () {
        G("command", "Journey.record", { eventName: eventName, customAttributes: attributes || {} });
      });
    };
  }

  // The mobile number is never kept in the site files: opening the page once with #mobile=+44... stores it
  // in this browser only (#mobile=clear removes it), and the link fragment is removed from the address bar.
  function journeyIdentity(id) {
    if (!id) return null;
    var key = "dwc-identity-mobile";
    var mobile = null;
    try {
      var link = window.location.hash.match(/(?:^#|&)mobile=([^&]+)/);
      if (link) {
        var value = decodeURIComponent(link[1]).replace(/[^\d+]/g, "");
        if (value) localStorage.setItem(key, value);
        else localStorage.removeItem(key);
        history.replaceState(null, "", window.location.pathname + window.location.search);
      }
      mobile = localStorage.getItem(key);
    } catch (err) {
      return null;
    }
    if (!mobile) return null;
    var traits = { cellPhone: mobile };
    if (id.givenName) traits.givenName = id.givenName;
    if (id.familyName) traits.familyName = id.familyName;
    // Barry's External Contact holds his external source IDs as digits only (no leading +).
    return { externalId: mobile.replace(/^\+/, ""), traits: traits };
  }

  function loadMessenger() {
    var bootstrapUrl = config.bootstrapUrl || "https://apps." + ({ "prod": "mypurecloud.com", "prod-euw1": "mypurecloud.ie", "prod-euc1": "mypurecloud.de", "prod-apse2": "mypurecloud.com.au", "prod-apne1": "mypurecloud.jp" }[environment] || environment.replace(/^prod-/, "") + ".pure.cloud") + "/genesys-bootstrap/genesys.min.js";
    (function (g, e, n, es, ys) {
      g["_genesysJs"] = e;
      g[e] = g[e] || function () { (g[e].q = g[e].q || []).push(arguments); };
      g[e].t = 1 * new Date();
      g[e].c = es;
      ys = document.createElement("script");
      ys.async = 1;
      ys.src = n;
      ys.charset = "utf-8";
      document.head.appendChild(ys);
    })(window, "Genesys", bootstrapUrl, { environment: environment, deploymentId: deploymentId });
  }
})();
