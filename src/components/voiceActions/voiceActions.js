
const voiceNavigationMap = {
  ROOM_PREVIEW: "Room Preview",
  PERFORMANCE_GRAPH: "Performance Graph",
  REPORTS: "Reports",
  PROFILE: "Profile",
  SETTINGS: "Settings",
  HOTEL_GALLERY: "Hotel Gallery",
  NOTIFICATION: "Notification",
  DEPARTURE_LIST: "Departure List",
  TODAYS_ARRIVALS: "Today’s Arrivals",
  DOCUMENT_SCANNER: "Document scanner",
  PREMIUM: "Premium",
};

const commandAliases = {
  ROOM_PREVIEW: [
    "room  kholo",
    "rooms kholo",
    "kamra kholo",
    "kamre kholo",
    "kamre dikhao",
    "room dikhao",
    "open rooms",
    "show rooms",
    "open room preview",
    "कमरा खोलो",
    "कमरे खोलो",
    "कमरे दिखाओ",
    "रूम खोलो",
    "room dashboard kholo",
    "रूम डैशबोर्ड खोलो",
  ],

  PERFORMANCE_GRAPH: [
    "performance graph kholo",
    "open performance graph",
    "परफॉर्मेंस खोलो",
    "ग्राफ खोलो",
  ],

  REPORTS: [
    "reports kholo",
    "open reports",
    "show reports",
    "रिपोर्ट खोलो",
    "रिपोर्ट दिखाओ",
    "रिपोर्ट्स खोलो",
  ],

  PROFILE: [
    "profile kholo",
    "open profile",
    "प्रोफाइल खोलो",
  ],

  SETTINGS: [
    "settings kholo",
    "open settings",
    "show settings",
    "सेटिंग खोलो",
    "सेटिंग्स खोलो",
  ],

  HOTEL_GALLERY: [
    "hotel gallery kholo",
    "open hotel gallery",
    "show hotel gallery",
    "गैलरी खोलो",
    "होटल गैलरी खोलो",
  ],

  NOTIFICATION: [
    "notification kholo",
    "open notification",
    "show notification",
    "नोटिफिकेशन खोलो",
  ],

  DEPARTURE_LIST: [
    "departure list kholo",
    "open departure list",
    "डिपार्चर लिस्ट खोलो",
    "डिपार्चर दिखाओ",
  ],

  TODAYS_ARRIVALS: [
    "today arrival kholo",
    "today arrivals kholo",
    "todays arrival kholo",
    "open arrivals",
    "show arrivals",
    "आज की अराइवल",
    "आज की एंट्री दिखाओ",
    "टुडे अराइवल खोलो",
  ],

  DOCUMENT_SCANNER: [
    "document scanner kholo",
    "open document scanner",
    "show document scanner",
    "स्कैनर खोलो",
    "डॉक्यूमेंट स्कैनर खोलो",
  ],

  PREMIUM: [
    "premium kholo",
    "open premium",
    "प्रीमियम खोलो",
    "प्रीमियम प्लान दिखाओ",
  ],
};

const normalizeCommand = (value = "") => {
  return value
    .toLowerCase()
    .normalize("NFC")
    .replace(/[.,!?;:'"’‘]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
};

// Local command matching

export const findLocalVoiceCommand = (
  userCommand,
  availableScreens = [],
  speechLanguage = "hi-IN"
) => {
  const command = normalizeCommand(userCommand);

  const isEnglish = speechLanguage === "en-IN";

  for (const [screenKey, aliases] of Object.entries(commandAliases)) {
    const matched = aliases.some((alias) =>
      command.includes(normalizeCommand(alias))
    );

    if (matched) {
      if (!availableScreens.includes(screenKey)) {
        return {
          action: "UNAVAILABLE",
          screen: screenKey,
          reply: isEnglish
            ? "This section is not available in your account."
            : "Ye section aapke account mein available nahi hai.",
        };
      }

      return {
        action: "NAVIGATE",
        screen: screenKey,
        reply: isEnglish
          ? `${voiceNavigationMap[screenKey]} is opening.`
          : `${voiceNavigationMap[screenKey]} open ho raha hai.`,
      };
    }
  }

  return null;
};


// Execute navigation
export const executeVoiceAction = (
  response,
  navigation,
  availableScreens = []
) => {
  try {
    if (response?.action !== "NAVIGATE") {
      return false;
    }

    const routeName = voiceNavigationMap[response.screen];

    if (!routeName) {
      console.log("Invalid voice screen:", response.screen);
      return false;
    }

    if (!availableScreens.includes(response.screen)) {
      console.log("Screen unavailable:", response.screen);
      return false;
    }

    if (!navigation || typeof navigation.navigate !== "function") {
      console.log("Drawer navigation is not available.");
      return false;
    }

    navigation.navigate(routeName);

    return true;

  } catch (error) {
    console.log("Voice action error:", error);
    return false;
  }
};
