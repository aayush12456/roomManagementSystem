
import React, { useState, useRef,useEffect } from "react";

import {
  View,
  Text,
  Pressable,
  Alert,
  ScrollView,
  useWindowDimensions,
} from "react-native";

import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from "expo-speech-recognition";

import * as Speech from "expo-speech";

import { useDispatch,useSelector } from "react-redux";

import { voiceToggleActions } from "../../Redux/Slice/voiceToggleSlice/voiceToggleSlice";

import { processVoiceCommand } from "../geminiService/geminiService";

import { executeVoiceAction , findLocalVoiceCommand, } from "../voiceActions/voiceActions";

import { voiceCheckinActions } from "../../Redux/Slice/voiceCheckinSlice/voiceCheckinSlice";

let cachedTtsVoices = null;
let ttsVoicesPromise = null;
let hindiTtsUnavailable = false;
let latestSpeechRequestId = 0;

const stopAssistantSpeech = () => {
  latestSpeechRequestId += 1;
  return Speech.stop();
};

const loadTtsVoices = async () => {
  if (Array.isArray(cachedTtsVoices) && cachedTtsVoices.length > 0) {
    return cachedTtsVoices;
  }
  if (!ttsVoicesPromise) {
    ttsVoicesPromise = Speech.getAvailableVoicesAsync()
      .then((voices) => {
        if (Array.isArray(voices) && voices.length > 0) {
          cachedTtsVoices = voices;
        }
        return Array.isArray(voices) ? voices : [];
      })
      .catch(() => [])
      .finally(() => {
        ttsVoicesPromise = null;
      });
  }
  return ttsVoicesPromise;
};

const pickVoiceForLang = (voices, targetLang) => {
  if (!Array.isArray(voices) || voices.length === 0) return null;
  const target = targetLang.toLowerCase();
  const base = target.split("-")[0];
  const matches = voices.filter((v) => {
    const lang = String(v?.language || "").toLowerCase();
    return lang === target || lang.startsWith(`${base}-`) || lang === base;
  });
  if (matches.length === 0) return null;

  const isLocal = (v) => {
    const id = String(v?.identifier || v?.name || "").toLowerCase();
    return !id.includes("network");
  };

  return (
    matches.find((v) => String(v?.language || "").toLowerCase() === target && isLocal(v)) ||
    matches.find((v) => isLocal(v)) ||
    matches.find((v) => String(v?.language || "").toLowerCase() === target) ||
    matches[0]
  );
};

const speakWithLanguageFallback = async (text, preferredLang, callbacks = {}) => {
  const requestId = ++latestSpeechRequestId;
  const cleanText = String(text || "");

  try {
    await Speech.stop();
  } catch (error) {}

  if (requestId !== latestSpeechRequestId) return;

  if (preferredLang === "en-IN") {
    Speech.speak(cleanText, {
      language: "en-IN",
      ...callbacks,
    });
    return;
  }

  const voices = await loadTtsVoices();
  if (requestId !== latestSpeechRequestId) return;

  const hindiVoice = pickVoiceForLang(voices, "hi-IN");

  const speakFallbackEnglish = () => {
    if (requestId !== latestSpeechRequestId) return;
    Speech.speak(cleanText, {
      language: "en-IN",
      ...callbacks,
    });
  };

  if (hindiTtsUnavailable || (voices.length > 0 && !hindiVoice)) {
    speakFallbackEnglish();
    return;
  }

  let started = false;
  const startedAt = Date.now();

  Speech.speak(cleanText, {
    // ExpoSpeech SpeechModule.kt uses Locale(language), so "hi" avoids Locale("hi-IN") parsing failure
    language: "hi",
    onStart: () => {
      started = true;
      callbacks.onStart?.();
    },
    onDone: () => {
      const elapsed = Date.now() - startedAt;
      if (
        requestId === latestSpeechRequestId &&
        (!started || elapsed < 80) &&
        cleanText.trim().length >= 8
      ) {
        hindiTtsUnavailable = true;
        speakFallbackEnglish();
        return;
      }
      callbacks.onDone?.();
    },
    onStopped: () => {
      callbacks.onStopped?.();
    },
    onError: (error) => {
      if (requestId === latestSpeechRequestId) {
        hindiTtsUnavailable = true;
        speakFallbackEnglish();
        return;
      }
      callbacks.onError?.(error);
    },
  });
};

const VoiceAssistantScreen = ({
  navigation,
  availableScreens = [],
  profile = null,
}) => {
  const dispatch = useDispatch();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const isCompactHeight = windowHeight < 700;
  const isCompactWidth = windowWidth < 360;
  const micOuterSize = Math.min(190, Math.max(132, Math.round(Math.min(windowWidth * 0.44, windowHeight * 0.23))));
  const micInnerSize = Math.round(micOuterSize * 0.81);

  const modalOpened = useSelector(
    (state) => state.voiceCheckin.modalOpened
  );
  const advanceModalOpened = useSelector(
    (state) => state.voiceCheckin.advanceModalOpened
  );

  const idTypeSelection = useSelector(
    (state) => state.voiceCheckin.idTypeSelection
  );

  const pickerSelection = useSelector(
    (state) => state.voiceCheckin.pickerSelection
  );
  const totalGuestsInput = useSelector(
    (state) => state.voiceCheckin.totalGuestsInput
  );

  const manualSelectionActive = useSelector(
    (state) => state.voiceCheckin.manualSelectionActive
  );

  const focusedField = useSelector(
    (state) => state.voiceCheckin.focusedField
  );
  const roomValidationError = useSelector(
    (state) => state.voiceCheckin.roomValidationError
  );
  const hotelDetailSelector = useSelector(
    (state) => state.getHotelDetails?.getHotelDetailsObj?.hotelObj
  );
  const retryTrigger = useSelector(
    (state) => state.voiceCheckin.retryTrigger
  );

  useEffect(() => {
    if (!totalGuestsInput || !modalOpened) return;
  
    const count = Number(totalGuestsInput);
  
    // Manual typing complete ho gayi
    manualSelectionRef.current = false;
  
    dispatch(
      voiceCheckinActions.resumeAfterManualSelection()
    );
  
    if (
      !Number.isInteger(count) ||
      count < 1 ||
      count > 10
    ) {
      dispatch(
        voiceCheckinActions.clearTotalGuestsInput()
      );
  
      speakAndListen(
        speechLanguage === "en-IN"
          ? "Please enter the total number of guests between one and ten."
          : "Please ek se das ke beech guests ki sankhya enter kijiye."
      );
  
      return;
    }
  
    totalGuestsRef.current = count;
  
    setExtraGuestIndex(0);
  
    dispatch(
      voiceCheckinActions.submitFieldAnswer({
        field: "totalCustomer",
        value: String(count),
      })
    );
  
    dispatch(
      voiceCheckinActions.clearTotalGuestsInput()
    );
  
    // Guest count ke hisaab se next step
    if (count > 1) {
      askExtraGuestField(0, 0);
    } else {
      askNonMandatoryConfirmation();
    }
  }, [totalGuestsInput, modalOpened]);
  const [checkinStep, _setCheckinStep] = useState(null);
  const checkinStepRef = useRef(null);

  const setCheckinStep = (step) => {
    checkinStepRef.current = step;
    _setCheckinStep(step);
  };
  const [extraGuestIndex, setExtraGuestIndex] = useState(0);

  const [recognizing, setRecognizing] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [speechLanguage, setSpeechLanguage] = useState("hi-IN");
  const [transcript, setTranscript] = useState("");
  const [assistantReply, setAssistantReply] = useState(
    "Namaste! Aap kya karna chahte hain?"
  );
  useEffect(() => {
    dispatch(
      voiceCheckinActions.updateAssistantUI({
        recognizing,
        processing,
        transcript,
        assistantReply,
        speechLanguage,
      })
    );
  }, [
    recognizing,
    processing,
    transcript,
    assistantReply,
    speechLanguage,
    dispatch,
  ]);

  const checkinFields = [
    {
      field: "customerName",
      step: "waiting_customerName",
      questionHindi: "Customer ka full name bataiye.",
      questionEnglish: "Please tell me the customer's full name.",
    },
    {
      field: "customerAddress",
      step: "waiting_customerAddress",
      questionHindi: "Customer ka address bataiye.",
      questionEnglish: "Please tell me the customer's address.",
    },
    {
      field: "customerPhoneNumber",
      step: "waiting_customerPhoneNumber",
      questionHindi: "Customer ka mobile number bataiye.",
      questionEnglish: "Please tell me the customer's mobile number.",
    },
    {
      field: "customerEmail",
      step: "waiting_customerEmail",
      questionHindi: "Customer ka email bataiye.",
      questionEnglish: "Please tell me the customer's email.",
    },
    {
      field: "customerCity",
      step: "waiting_customerCity",
      questionHindi: "Customer kis city se hain?",
      questionEnglish: "Which city is the customer from?",
    },
    {
      field: "customerIdDetails",
      step: "waiting_customerIdDetails",
      questionHindi: "Selected ID Type ki details bataiye.",
      questionEnglish: "Please tell me the selected ID Type details.",
    },
    {
      field: "totalCustomer",
      step: "waiting_totalCustomer",
      questionHindi: "Total kitne guests hain type karo.",
      questionEnglish: "Please type the total number of guests.",
    },
    {
      field: "relation",
      step: "waiting_relation",
      questionHindi: "Please relation bataiye.",
      questionEnglish: "Please tell me the customer's relation.",
    },
    {
      field: "customerOccupation",
      step: "waiting_customerOccupation",
      questionHindi: "Please occupation bataiye.",
      questionEnglish: "Please tell me the customer's occupation.",
    },
    {
      field: "customerDestination",
      step: "waiting_customerDestination",
      questionHindi: "Please destination bataiye.",
      questionEnglish: "Please tell me the customer's destination.",
    },
    {
      field: "reasonToStay",
      step: "waiting_reasonToStay",
      questionHindi: "Please purpose of visit bataiye.",
      questionEnglish: "Please tell me the purpose of visit.",
    },
    {
      field: "totalPayment",
      step: "waiting_totalPayment",
      questionHindi: "Total amount bataiye.",
      questionEnglish: "Please tell me the total amount.",
    },
    {
      field: "paymentPaid",
      step: "waiting_paymentPaid",
      questionHindi: "Kitna payment paid hua hai?",
      questionEnglish: "How much payment has been paid?",
    },
  ];

  const dateTimeSteps = [
    {
      field: "checkInDate",
      step: "waiting_checkInDate",
      questionHindi: "Please Check-In Date select kijiye.",
      questionEnglish: "Please select the Check-In Date.",
    },
    {
      field: "checkInTime",
      step: "waiting_checkInTime",
      questionHindi: "Ab Check-In Time select kijiye.",
      questionEnglish: "Now please select the Check-In Time.",
    },
    {
      field: "checkOutDate",
      step: "waiting_checkOutDate",
      questionHindi: "Ab Check-Out Date select kijiye.",
      questionEnglish: "Now please select the Check-Out Date.",
    },
    {
      field: "personalCheckOutTime",
      step: "waiting_personalCheckOutTime",
      questionHindi: "Ab Personal Check-Out Time select kijiye.",
      questionEnglish: "Now please select the Personal Check-Out Time.",
    },
  ];
  const extraGuestFields = [
    {
      field: "customerName",
      questionHindi: "ka full name bataiye.",
      questionEnglish: "please tell me the full name.",
    },
    {
      field: "customerAddress",
      questionHindi: "ka address bataiye.",
      questionEnglish: "please tell me the address.",
    },
    {
      field: "customerPhoneNumber",
      questionHindi: "ka mobile number bataiye.",
      questionEnglish: "please tell me the mobile number.",
    },
    {
      field: "customerIdDetails",
      questionHindi: "ki ID details bataiye.",
      questionEnglish: "please tell me the ID details.",
    },
  ];

  const advanceBookingFields = [
    {
      field: "customerName",
      step: "waiting_advance_customerName",
      questionHindi: "Customer ka full name bataiye.",
      questionEnglish: "Please tell me the customer's full name.",
    },
    {
      field: "customerAddress",
      step: "waiting_advance_customerAddress",
      questionHindi: "Customer ka address bataiye.",
      questionEnglish: "Please tell me the customer's address.",
    },
    {
      field: "customerPhoneNumber",
      step: "waiting_advance_customerPhoneNumber",
      questionHindi: "Customer ka mobile number bataiye.",
      questionEnglish: "Please tell me the customer's mobile number.",
    },
    {
      field: "customerEmail",
      step: "waiting_advance_customerEmail",
      questionHindi: "Customer ka email bataiye.",
      questionEnglish: "Please tell me the customer's email.",
    },
    {
      field: "totalPayment",
      step: "waiting_advance_totalPayment",
      questionHindi: "Total amount bataiye.",
      questionEnglish: "Please tell me the total amount.",
    },
    {
      field: "advancePayment",
      step: "waiting_advance_advancePayment",
      questionHindi: "Advance payment kitna paid hua hai?",
      questionEnglish: "How much advance payment has been paid?",
    },
    {
      field: "executiveName",
      step: "waiting_advance_executiveName",
      questionHindi: "Front desk executive ka name bataiye.",
      questionEnglish: "Please tell me the front desk executive name.",
    },
  ];

  const advanceDateRef = useRef("");

  const parseSpokenDate = (text) => {
    if (!text || typeof text !== "string") return null;

    const devanagariDigits = {
      "०": "0", "१": "1", "२": "2", "३": "3", "४": "4",
      "५": "5", "६": "6", "७": "7", "८": "8", "९": "9",
    };

    let clean = text.trim();
    for (const [d, a] of Object.entries(devanagariDigits)) {
      clean = clean.split(d).join(a);
    }

    clean = clean
      .toLowerCase()
      .replace(/(\d+)(st|nd|rd|th)\b/gi, "$1")
      .replace(/[,।!?]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const formatDDMMYYYY = (dateObj) => {
      const dd = String(dateObj.getDate()).padStart(2, "0");
      const mm = String(dateObj.getMonth() + 1).padStart(2, "0");
      const yyyy = dateObj.getFullYear();
      return `${dd}/${mm}/${yyyy}`;
    };

    const words = clean.split(" ");
    if (
      ["today", "aaj", "आज"].some((w) => words.includes(w))
    ) {
      return { date: formatDDMMYYYY(todayStart) };
    }
    if (
      ["day after tomorrow", "parso", "parson", "परसों", "परसो"].some((w) =>
        w.includes(" ") ? clean.includes(w) : words.includes(w)
      )
    ) {
      const d = new Date(todayStart);
      d.setDate(d.getDate() + 2);
      return { date: formatDDMMYYYY(d) };
    }
    if (
      ["tomorrow", "kal", "कल"].some((w) => words.includes(w))
    ) {
      const d = new Date(todayStart);
      d.setDate(d.getDate() + 1);
      return { date: formatDDMMYYYY(d) };
    }

    const hindiWordNums = {
      "एक": 1, "पहली": 1, "पहला": 1,
      "दो": 2, "दूसरी": 2, "तीन": 3, "तीसरी": 3, "चार": 4, "पांच": 5, "पाँच": 5,
      "छह": 6, "छः": 6, "सात": 7, "आठ": 8, "नौ": 9, "दस": 10,
      "ग्यारह": 11, "बारह": 12, "तेरह": 13, "चौदह": 14, "पंद्रह": 15,
      "सोलह": 16, "सत्रह": 17, "अठारह": 18, "उन्नीस": 19, "बीस": 20,
      "इक्कीस": 21, "बाईस": 22, "बाइस": 22, "तेईस": 23, "चौबीस": 24,
      "पच्चीस": 25, "छब्बीस": 26, "सत्ताईस": 27, "अट्ठाईस": 28,
      "उनतीस": 29, "तीस": 30, "इकतीस": 31,
    };
    const replacedTokens = words.map((tok) =>
      tok in hindiWordNums ? String(hindiWordNums[tok]) : tok
    );
    clean = replacedTokens.join(" ");

    const buildValidatedDate = (day, month, year) => {
      if (month < 1 || month > 12 || day < 1 || day > 31) return null;
      const fullYear = year < 100 ? 2000 + year : year;
      const candidate = new Date(fullYear, month - 1, day);
      if (
        candidate.getFullYear() !== fullYear ||
        candidate.getMonth() !== month - 1 ||
        candidate.getDate() !== day
      ) {
        return null;
      }
      if (candidate < todayStart) {
        return { error: "PAST_DATE" };
      }
      return { date: formatDDMMYYYY(candidate) };
    };

    const slashMatch = clean.match(/\b(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?\b/);
    if (slashMatch) {
      const day = parseInt(slashMatch[1], 10);
      const month = parseInt(slashMatch[2], 10);
      const year = slashMatch[3] ? parseInt(slashMatch[3], 10) : now.getFullYear();
      return buildValidatedDate(day, month, year);
    }

    const monthMap = {
      jan: 1, january: 1, "जनवरी": 1,
      feb: 2, february: 2, "फरवरी": 2,
      mar: 3, march: 3, "मार्च": 3,
      apr: 4, april: 4, "अप्रैल": 4, "अप्रेल": 4,
      may: 5, "मई": 5,
      jun: 6, june: 6, "जून": 6,
      jul: 7, july: 7, "जुलाई": 7,
      aug: 8, august: 8, "अगस्त": 8,
      sep: 9, sept: 9, september: 9, "सितंबर": 9, "सितम्बर": 9,
      oct: 10, october: 10, "अक्टूबर": 10, "अक्तूबर": 10,
      nov: 11, november: 11, "नवंबर": 11, "नवम्बर": 11,
      dec: 12, december: 12, "दिसंबर": 12, "दिसम्बर": 12,
    };

    const cleanTokens = clean.split(" ");
    let matchedMonth = null;
    for (const t of cleanTokens) {
      if (t in monthMap) {
        matchedMonth = monthMap[t];
        break;
      }
    }

    const numTokens = cleanTokens
      .filter((t) => /^\d+$/.test(t))
      .map((t) => parseInt(t, 10));

    if (matchedMonth && numTokens.length > 0) {
      let day = null;
      let year = now.getFullYear();
      for (const n of numTokens) {
        if (n >= 1 && n <= 31 && day === null) {
          day = n;
        } else if (n >= 1000) {
          year = n;
        }
      }
      if (day !== null) {
        let res = buildValidatedDate(day, matchedMonth, year);
        if (res?.error === "PAST_DATE" && !numTokens.some((n) => n >= 1000)) {
          res = buildValidatedDate(day, matchedMonth, year + 1);
        }
        return res;
      }
    }

    if (
      !matchedMonth &&
      numTokens.length === 1 &&
      numTokens[0] >= 1 &&
      numTokens[0] <= 31 &&
      /\b(tarikh|tareekh|date)\b|तारीख|ता/.test(clean)
    ) {
      const day = numTokens[0];
      let res = buildValidatedDate(day, now.getMonth() + 1, now.getFullYear());
      if (res?.error === "PAST_DATE") {
        const nextMonth = now.getMonth() + 2;
        const yr = nextMonth > 12 ? now.getFullYear() + 1 : now.getFullYear();
        const mo = nextMonth > 12 ? 1 : nextMonth;
        res = buildValidatedDate(day, mo, yr);
      }
      return res;
    }

    if (numTokens.length >= 2) {
      const day = numTokens[0];
      const month = numTokens[1];
      const year = numTokens[2] && numTokens[2] >= 1000 ? numTokens[2] : now.getFullYear();
      return buildValidatedDate(day, month, year);
    }

    return null;
  };

  const convertFloorName = (title) => {
    const irregulars = {
      one: "First",
      two: "Second",
      three: "Third",
      five: "Fifth",
      eight: "Eighth",
      nine: "Ninth",
      twelve: "Twelfth",
      ground: "Ground",
    };
    const [wordPart] = String(title || "").split(/Floor/i);
    const lowerWord = wordPart.toLowerCase();
    const ordinal =
      irregulars[lowerWord] ||
      lowerWord.charAt(0).toUpperCase() + lowerWord.slice(1) + "th";
    return `${ordinal} Floor`;
  };

  const findMatchedFloor = (spokenText, roomMap) => {
    if (!spokenText || !roomMap || typeof roomMap !== "object") return null;

    const clean = spokenText
      .toLowerCase()
      .normalize("NFC")
      .replace(/[.,!?;:'"’‘।]/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    const floorSynonyms = [
      { keys: ["ground"], aliases: ["ground", "ग्राउंड", "जीरो", "zero", "0"] },
      { keys: ["one", "first"], aliases: ["first", "1st", "one", "1", "फर्स्ट", "पहला", "पहली", "एक"] },
      { keys: ["two", "second"], aliases: ["second", "2nd", "two", "2", "सेकंड", "दूसरा", "दूसरी", "दो"] },
      { keys: ["three", "third"], aliases: ["third", "3rd", "three", "3", "थर्ड", "तीसरा", "तीसरी", "तीन"] },
      { keys: ["four", "fourth"], aliases: ["fourth", "4th", "four", "4", "फोर्थ", "चौथा", "चौथी", "चार"] },
      { keys: ["five", "fifth"], aliases: ["fifth", "5th", "five", "5", "फिफ्थ", "पांचवा", "पांचवां", "पांचवी", "पांच", "पाँच"] },
      { keys: ["six", "sixth"], aliases: ["sixth", "6th", "six", "6", "सिक्स्थ", "छठा", "छठी", "छह", "छः"] },
      { keys: ["seven", "seventh"], aliases: ["seventh", "7th", "seven", "7", "सेवंथ", "सातवा", "सातवां", "सातवी", "सात"] },
      { keys: ["eight", "eighth"], aliases: ["eighth", "8th", "eight", "8", "एट्थ", "आठवा", "आठवां", "आठवी", "आठ"] },
      { keys: ["nine", "ninth"], aliases: ["ninth", "9th", "nine", "9", "नाइंथ", "नौवा", "नौवां", "नौवी", "नौ"] },
      { keys: ["ten", "tenth"], aliases: ["tenth", "10th", "ten", "10", "टेंथ", "दसवा", "दसवां", "दसवी", "दस"] },
      { keys: ["eleven", "eleventh"], aliases: ["eleventh", "11th", "eleven", "11", "ग्यारहवा", "ग्यारह"] },
      { keys: ["twelve", "twelfth"], aliases: ["twelfth", "12th", "twelve", "12", "बारहवा", "बारह"] },
    ];

    const tokens = clean.split(" ");
    const entries = Object.entries(roomMap);

    // 1. Direct match on display name or raw key
    for (const [floorKey, floorRooms] of entries) {
      const display = convertFloorName(floorKey).toLowerCase();
      if (clean.includes(display) || clean.includes(floorKey.toLowerCase())) {
        return { floorKey, floorRooms, displayName: convertFloorName(floorKey) };
      }
    }

    // 2. Match via floor synonyms
    for (const group of floorSynonyms) {
      const matchedAlias = group.aliases.some((alias) =>
        alias.includes(" ") ? clean.includes(alias) : tokens.includes(alias)
      );
      if (matchedAlias) {
        const found = entries.find(([floorKey]) => {
          const wordPart = floorKey.split(/Floor/i)[0].toLowerCase();
          return group.keys.includes(wordPart);
        });
        if (found) {
          return {
            floorKey: found[0],
            floorRooms: found[1],
            displayName: convertFloorName(found[0]),
          };
        }
      }
    }

    return null;
  };
  const convertGuestCount = (text) => {
    const value = text.toLowerCase().trim();
  
    const numberWords = {
      "एक": 1,
      "एक व्यक्ति": 1,
      "दो": 2,
      "दो लोग": 2,
      "तीन": 3,
      "चार": 4,
      "पांच": 5,
      "पाँच": 5,
      "छह": 6,
      "सात": 7,
      "आठ": 8,
      "नौ": 9,
      "दस": 10,
      "one": 1,
      "two": 2,
      "three": 3,
      "four": 4,
      "five": 5,
      "six": 6,
      "seven": 7,
      "eight": 8,
      "nine": 9,
      "ten": 10,
    };
  
    const digitMatch = value.match(/\d+/);
  
    if (digitMatch) {
      return Math.max(1, Math.min(10, Number(digitMatch[0])));
    }
  
    for (const word in numberWords) {
      if (value.includes(word)) {
        return numberWords[word];
      }
    }
  
    return null;
  };
  const cleanIdDetails = (text) => {
    if (!text) return "";

    let cleaned = text.trim();

    // English number words to digits
    const numberWords = {
      zero: "0",
      one: "1",
      two: "2",
      three: "3",
      four: "4",
      five: "5",
      six: "6",
      seven: "7",
      eight: "8",
      nine: "9",
    };

    for (const [word, num] of Object.entries(numberWords)) {
      const regex = new RegExp(`\\b${word}\\b`, "gi");
      cleaned = cleaned.replace(regex, num);
    }

    // Hindi number words & Devanagari digits
    const hindiNumberMap = {
      "शून्य": "0",
      "जीरो": "0",
      "एक": "1",
      "दो": "2",
      "तीन": "3",
      "चार": "4",
      "पांच": "5",
      "पाँच": "5",
      "छह": "6",
      "छः": "6",
      "सात": "7",
      "आठ": "8",
      "नौ": "9",
      "०": "0",
      "१": "1",
      "२": "2",
      "३": "3",
      "४": "4",
      "५": "5",
      "६": "6",
      "७": "7",
      "८": "8",
      "९": "9",
    };

    for (const [hWord, num] of Object.entries(hindiNumberMap)) {
      cleaned = cleaned.split(hWord).join(num);
    }

    // Hindi phonetic letters to English
    const hindiLetters = {
      "डब्ल्यू": "W",
      "एक्स": "X",
      "ज़ेड": "Z",
      "जेड": "Z",
      "क्यू": "Q",
      "आई": "I",
      "एच": "H",
      "जी": "G",
      "एफ": "F",
      "डी": "D",
      "सी": "C",
      "बी": "B",
      "ए": "A",
      "ई": "E",
      "जे": "J",
      "के": "K",
      "एल": "L",
      "एम": "M",
      "एन": "N",
      "ओ": "O",
      "पी": "P",
      "आर": "R",
      "एस": "S",
      "टी": "T",
      "यू": "U",
      "वी": "V",
      "वाई": "Y",
      "फ": "F",
      "प": "P",
      "क": "K",
    };

    const sortedHindiLetters = Object.keys(hindiLetters).sort(
      (a, b) => b.length - a.length
    );

    for (const hLetter of sortedHindiLetters) {
      cleaned = cleaned.split(hLetter).join(hindiLetters[hLetter]);
    }

    // Keep only English alphabets and numbers, in UPPERCASE
    const alphanumeric = cleaned.toUpperCase().replace(/[^A-Z0-9]/g, "");

    return alphanumeric || cleaned.toUpperCase().trim();
  };

  const parseSpokenAmount = (text) => {
    if (!text || typeof text !== "string") return null;

    // Convert Devanagari digits to ASCII digits
    const devanagariMap = {
      "०": "0",
      "१": "1",
      "२": "2",
      "३": "3",
      "४": "4",
      "५": "5",
      "६": "6",
      "७": "7",
      "८": "8",
      "९": "9",
    };

    let normalized = text.trim();
    for (const [dDigit, aDigit] of Object.entries(devanagariMap)) {
      normalized = normalized.split(dDigit).join(aDigit);
    }

    normalized = normalized
      .toLowerCase()
      .replace(/,/g, "")
      .replace(/₹/g, " ")
      .replace(/\b(\d+(?:\.\d+)?)\s*k\b/gi, (_, num) => String(parseFloat(num) * 1000))
      .replace(/[.,!?;:'"’‘।\-_/]+/g, (m) => (m === "." ? "." : " "))
      .replace(/\s+/g, " ")
      .trim();

    if (!normalized) return null;

    const zeroPhrases = [
      "zero",
      "nil",
      "none",
      "nothing",
      "शून्य",
      "जीरो",
      "ज़िरो",
      "कुछ नहीं",
      "नहीं",
      "kuch nahi",
      "kuchh nahi",
      "nahi",
    ];
    if (zeroPhrases.includes(normalized)) {
      return "0";
    }

    const numberWords = {
      // English
      zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5,
      six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
      eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
      sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
      twenty: 20, thirty: 30, forty: 40, fifty: 50,
      sixty: 60, seventy: 70, eighty: 80, ninety: 90,

      // Hindi Devanagari (0 - 99)
      "शून्य": 0, "जीरो": 0, "ज़िरो": 0,
      "एक": 1, "दो": 2, "तीन": 3, "चार": 4, "पांच": 5, "पाँच": 5,
      "छह": 6, "छः": 6, "छे": 6, "सात": 7, "आठ": 8, "नौ": 9, "दस": 10,
      "ग्यारह": 11, "बारह": 12, "तेरह": 13, "चौदह": 14, "पंद्रह": 15, "पन्द्रह": 15,
      "सोलह": 16, "सत्रह": 17, "अठारह": 18, "अट्ठारह": 18, "उन्नीस": 19, "बीस": 20,
      "इक्कीस": 21, "बाईस": 22, "बाइस": 22, "तेईस": 23, "तेइस": 23, "चौबीस": 24,
      "पच्चीस": 25, "पचीस": 25, "छब्बीस": 26, "सत्ताईस": 27, "सत्ताइस": 27,
      "अट्ठाईस": 28, "अठाईस": 28, "उनतीस": 29, "तीस": 30,
      "इकतीस": 31, "बत्तीस": 32, "तैंतीस": 33, "चौंतीस": 34, "पैंतीस": 35,
      "छत्तीस": 36, "सैंतीस": 37, "अड़तीस": 38, "उनतालीस": 39, "चालीस": 40,
      "इकतालीस": 41, "बयालीस": 42, "तैंतालीस": 43, "चवालीस": 44, "पैंतालीस": 45,
      "छियालीस": 46, "सैंतालीस": 47, "अड़तालीस": 48, "उनचास": 49, "पचास": 50,
      "इक्यावन": 51, "बावन": 52, "तिरेपन": 53, "चौवन": 54, "पचपन": 55,
      "छप्पन": 56, "सत्तावन": 57, "अट्ठावन": 58, "उनसठ": 59, "साठ": 60,
      "इकसठ": 61, "बासठ": 62, "तिरेसठ": 63, "चौंसठ": 64, "पैंसठ": 65,
      "छियासठ": 66, "सरसठ": 67, "अड़सठ": 68, "उनहत्तर": 69, "सत्तर": 70,
      "इकहत्तर": 71, "बहत्तर": 72, "तिहत्तर": 73, "चौहत्तर": 74, "पचहत्तर": 75,
      "छिहत्तर": 76, "सतहत्तर": 77, "अठहत्तर": 78, "उन्यासी": 79, "अस्सी": 80,
      "इक्यासी": 81, "बयासी": 82, "तिरासी": 83, "चौरासी": 84, "पचासी": 85,
      "छियासी": 86, "सत्तासी": 87, "अट्ठासी": 88, "नवासी": 89, "नब्बे": 90,
      "इक्यानवे": 91, "बानवे": 92, "तिरानवे": 93, "चौरानवे": 94, "पचानवे": 95,
      "छियानवे": 96, "सत्तानवे": 97, "अट्ठानवे": 98, "निन्यानवे": 99,

      // Hinglish common numbers
      ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5,
      chhe: 6, che: 6, saat: 7, sat: 7, aath: 8, ath: 8, nau: 9, das: 10,
      gyarah: 11, barah: 12, terah: 13, chaudah: 14, pandrah: 15,
      solah: 16, satrah: 17, atharah: 18, unnis: 19, bees: 20, bis: 20,
      pachis: 25, pachchis: 25, tees: 30, tis: 30, paintis: 35,
      chalis: 40, chaalis: 40, pachas: 50, pachaas: 50,
      saath: 60, sath: 60, sattar: 70, assi: 80, nabbe: 90,
    };

    const unitMap = {
      hundred: 100,
      "सौ": 100,
      sau: 100,
      so: 100,
      thousand: 1000,
      "हजार": 1000,
      "हज़ार": 1000,
      hazar: 1000,
      hazaar: 1000,
      hajar: 1000,
      hajaar: 1000,
      lakh: 100000,
      lac: 100000,
      "लाख": 100000,
      million: 1000000,
      crore: 10000000,
      "करोड़": 10000000,
      "करोड": 10000000,
    };

    const fractionWords = {
      "डेढ़": 1.5,
      "डेढ़": 1.5,
      dedh: 1.5,
      "ढाई": 2.5,
      "अढ़ाई": 2.5,
      dhai: 2.5,
    };

    const modifierWords = {
      "साढ़े": 0.5,
      "साढे": 0.5,
      sadhe: 0.5,
      "सवा": 0.25,
      sawa: 0.25,
      "पौने": -0.25,
      paune: -0.25,
    };

    const tokens = normalized.split(" ");
    let total = 0;
    let current = 0;
    let pendingMod = 0;
    let matchedAny = false;

    for (const rawToken of tokens) {
      const token = rawToken.replace(/^\.+|\.+$/g, "");
      if (!token) continue;

      if (/^\d+(\.\d+)?$/.test(token)) {
        current += parseFloat(token);
        matchedAny = true;
        continue;
      }

      if (token in numberWords) {
        current += numberWords[token];
        matchedAny = true;
        continue;
      }

      if (token in fractionWords) {
        current += fractionWords[token];
        matchedAny = true;
        continue;
      }

      if (token in modifierWords) {
        pendingMod = modifierWords[token];
        matchedAny = true;
        continue;
      }

      if (token in unitMap) {
        const unit = unitMap[token];
        matchedAny = true;

        let base = current > 0 ? current : 1;
        if (pendingMod !== 0) {
          base = Math.max(0, base + pendingMod);
          pendingMod = 0;
        }

        if (unit === 100) {
          current = base * 100;
        } else {
          total += base * unit;
          current = 0;
        }
      }
    }

    if (!matchedAny) return null;

    if (pendingMod !== 0 && current > 0) {
      current = Math.max(0, current + pendingMod);
    }

    const finalValue = total + current;
    if (!Number.isFinite(finalValue) || finalValue < 0) return null;

    return Number.isInteger(finalValue)
      ? String(finalValue)
      : String(Number(finalValue.toFixed(2)));
  };
  const askExtraGuestField = (index, fieldIndex = 0) => {
    const field = extraGuestFields[fieldIndex];
  
    if (!field) return;
  
    setCheckinStep(`waiting_extra_${field.field}`);
    dispatch(
      voiceCheckinActions.setActiveField({
        field: field.field,
        guestType: "extra",
        index,
      })
    );
  
    const reply =
      speechLanguage === "en-IN"
        ? `Extra guest ${index + 1}, ${field.questionEnglish}`
        : `Extra guest ${index + 1} ${field.questionHindi}`;
  
    speakAndListen(reply);
  };
  const askNextMainField = (fieldIndex) => {
    const nextField = checkinFields[fieldIndex];
  
    if (nextField) {
      setCheckinStep(nextField.step);
      dispatch(
        voiceCheckinActions.setActiveField({
          field: nextField.field,
        })
      );
  
      speakAndListen(
        speechLanguage === "en-IN"
          ? nextField.questionEnglish
          : nextField.questionHindi
      );
    } else {
      setCheckinStep("completed");
      dispatch(
        voiceCheckinActions.setActiveField({
          field: "customerSignature",
        })
      );
  
      speakAndListen(
        speechLanguage === "en-IN"
          ? "All customer details have been filled. Please get the customer's signature and proceed with Check In."
          : "Customer ki saari details fill ho gayi hain. Customer se signature karaiye aur Check In kariye."
      );
    }
  };

  const askNonMandatoryConfirmation = () => {
    manualSelectionRef.current = false;
    dispatch(voiceCheckinActions.resumeAfterManualSelection());

    setCheckinStep("waiting_non_mandatory_confirmation");

    const reply =
      speechLanguage === "en-IN"
        ? "Relation, Occupation, Destination, and Purpose of visit are non-mandatory fields. Would you like to provide details for these? Please say Yes or No."
        : "Relation, Occupation, Destination aur Purpose of visit ye saari non mandatory fields hain. Kya aap inke baare me batana chahte hain? Yes ya No boliye.";

    speakAndListen(reply);
  };


  const primaryIdTypeRef = useRef("");
  const extraIdTypesRef = useRef({});

  useEffect(() => {
    if (!idTypeSelection || !modalOpened) return;
  
    const selectedIdType = idTypeSelection.value;
    if (!selectedIdType) {
      dispatch(voiceCheckinActions.clearIdTypeSelection());
      return;
    }
  
    const isPrimary =
      idTypeSelection.guestType === "primary" ||
      checkinStep === "waiting_primary_id_type" ||
      checkinStepRef.current === "waiting_primary_id_type";

    const isExtra =
      idTypeSelection.guestType === "extra" ||
      checkinStep === "waiting_extra_id_type" ||
      checkinStepRef.current === "waiting_extra_id_type";
  
    if (isPrimary) {
      primaryIdTypeRef.current = selectedIdType;
      const reply =
        speechLanguage === "en-IN"
          ? `Please tell me the ${selectedIdType} details.`
          : `${selectedIdType} details bataiye.`;
  
      setCheckinStep("waiting_customerIdDetails");
      manualSelectionRef.current = false;
      dispatch(voiceCheckinActions.resumeAfterManualSelection());
      dispatch(
        voiceCheckinActions.setActiveField({
          field: "customerIdDetails",
        })
      );
      speakAndListen(reply);
    } else if (isExtra) {
      const idx = idTypeSelection.index ?? extraGuestIndex;
      setExtraGuestIndex(idx);
      extraIdTypesRef.current[idx] = selectedIdType;

      const reply =
        speechLanguage === "en-IN"
          ? `Extra guest ${idx + 1}, please tell me the ${selectedIdType} details.`
          : `Extra guest ${idx + 1} ki ${selectedIdType} details bataiye.`;
      setCheckinStep("waiting_extra_customerIdDetails");
      manualSelectionRef.current = false;
      dispatch(voiceCheckinActions.resumeAfterManualSelection());
      dispatch(
        voiceCheckinActions.setActiveField({
          field: "customerIdDetails",
          guestType: "extra",
          index: idx,
        })
      );
      speakAndListen(reply);
    }
  
    dispatch(voiceCheckinActions.clearIdTypeSelection());
  
  }, [
    idTypeSelection,
    modalOpened,
    checkinStep,
    extraGuestIndex,
    speechLanguage,
    dispatch,
  ]);
  

  const commandHandledRef = useRef(false);
  const assistantActiveRef = useRef(true);

  const totalGuestsRef = useRef(1);

  const recognitionActiveRef = useRef(false);
const recognitionStartingRef = useRef(false);
const pendingReplyRef = useRef(null);
const isSpeakingRef = useRef(false);
const restartTimerRef = useRef(null);
const sessionHadErrorRef = useRef(false);
const networkRetryCountRef = useRef(0);
const noSpeechRetryCountRef = useRef(0);
const nomatchHandledRef = useRef(false);
const keepSpeechOnUnmountRef = useRef(false);

const manualSelectionRef = useRef(false);

const clearRestartTimer = () => {
  if (restartTimerRef.current) {
    clearTimeout(restartTimerRef.current);
    restartTimerRef.current = null;
  }
};

const isAutoListenBookingStep = (step) => {
  if (!step) return false;
  if (
    step === "waiting_room" ||
    step === "waiting_advance_date" ||
    step === "waiting_advance_room" ||
    step === "waiting_maintenance_floor"
  ) {
    return true;
  }
  if (step.startsWith("waiting_extra_") && step !== "waiting_extra_id_type") {
    return true;
  }
  if (advanceBookingFields.some((item) => item.step === step)) {
    return true;
  }
  return checkinFields.some(
    (item) => item.step === step && item.field !== "totalCustomer"
  );
};

const scheduleListening = (delayMs = 450) => {
  clearRestartTimer();
  restartTimerRef.current = setTimeout(() => {
    restartTimerRef.current = null;
    if (
      assistantActiveRef.current &&
      !isSpeakingRef.current &&
      !pendingReplyRef.current &&
      !recognitionActiveRef.current &&
      !recognitionStartingRef.current
    ) {
      startListening();
    }
  }, delayMs);
};

const retryActiveStepOnNoResult = (delayMs = 600) => {
  if (
    !assistantActiveRef.current ||
    pendingReplyRef.current ||
    isSpeakingRef.current ||
    commandHandledRef.current ||
    manualSelectionRef.current ||
    !isAutoListenBookingStep(checkinStepRef.current)
  ) {
    return false;
  }

  if (noSpeechRetryCountRef.current >= 2) {
    return false;
  }

  noSpeechRetryCountRef.current += 1;
  scheduleListening(delayMs);
  return true;
};

  const speechTokenRef = useRef(0);

  const closeAssistant = () => {
    clearRestartTimer();
    speechTokenRef.current += 1;
    keepSpeechOnUnmountRef.current = false;
    assistantActiveRef.current = false;
    recognitionActiveRef.current = false;
    recognitionStartingRef.current = false;
    pendingReplyRef.current = null;
    isSpeakingRef.current = false;
    sessionHadErrorRef.current = false;
    networkRetryCountRef.current = 0;
    noSpeechRetryCountRef.current = 0;
    nomatchHandledRef.current = false;
    primaryIdTypeRef.current = "";
    extraIdTypesRef.current = {};
  
    try {
      ExpoSpeechRecognitionModule.stop();
    } catch (error) {
      console.log("Recognition stop error:", error);
    }
  
    stopAssistantSpeech();
  
    dispatch(voiceCheckinActions.resetVoiceCheckin());
    dispatch(voiceToggleActions.closeVoiceAssist());
  };

  useEffect(() => {
    loadTtsVoices();
    return () => {
      clearRestartTimer();
      speechTokenRef.current += 1;
      assistantActiveRef.current = false;
      recognitionActiveRef.current = false;
      recognitionStartingRef.current = false;
      pendingReplyRef.current = null;
      isSpeakingRef.current = false;
      sessionHadErrorRef.current = false;
      networkRetryCountRef.current = 0;
      noSpeechRetryCountRef.current = 0;
      nomatchHandledRef.current = false;
      primaryIdTypeRef.current = "";
      extraIdTypesRef.current = {};
      try {
        ExpoSpeechRecognitionModule.stop();
      } catch (error) {}
      if (!keepSpeechOnUnmountRef.current) {
        stopAssistantSpeech();
      }
    };
  }, []);
  useEffect(() => {
    if (modalOpened && checkinStep === "waiting_modal") {
      const firstField = checkinFields[0];
  
      setCheckinStep(firstField.step);
      dispatch(
        voiceCheckinActions.setActiveField({
          field: firstField.field,
        })
      );
  
      const reply =
        speechLanguage === "en-IN"
          ? firstField.questionEnglish
          : firstField.questionHindi;
  
      speakAndListen(reply);
    }
  }, [modalOpened, checkinStep]);

  useEffect(() => {
    if (advanceModalOpened && checkinStep === "waiting_advance_modal") {
      const firstField = advanceBookingFields[0];

      setCheckinStep(firstField.step);
      dispatch(
        voiceCheckinActions.setActiveField({
          field: firstField.field,
        })
      );

      const reply =
        speechLanguage === "en-IN"
          ? firstField.questionEnglish
          : firstField.questionHindi;

      speakAndListen(reply);
    }
  }, [advanceModalOpened, checkinStep]);

  useEffect(() => {
    if (!roomValidationError || !assistantActiveRef.current) return;

    const errorType = roomValidationError.type;
    const errRoomNo = roomValidationError.roomNo;
    const errDate = roomValidationError.date;
    dispatch(voiceCheckinActions.clearRoomValidationError());

    if (errorType === "ALREADY_BOOKED") {
      setCheckinStep("waiting_room");
      speakAndListen(
        speechLanguage === "en-IN"
          ? "This room is already booked. Please say an empty room number."
          : "Ye room already booked hai. Aap empty room boliye."
      );
      return;
    }

    if (errorType === "ADVANCE_ROOM_BOOKED") {
      setCheckinStep("waiting_advance_room");
      speakAndListen(
        speechLanguage === "en-IN"
          ? `Room ${errRoomNo} is already booked on ${errDate}. Please say another room number.`
          : `Room number ${errRoomNo} ${errDate} ko already booked hai. Aap koi aur room number boliye.`
      );
      return;
    }

    if (errorType === "ALREADY_ADVANCE_BOOKED") {
      setCheckinStep("waiting_advance_room");
      speakAndListen(
        speechLanguage === "en-IN"
          ? `Room ${errRoomNo} already has an advance booking on ${errDate}. Please say another room number.`
          : `Is date par is room mein already advance booking hai. Aap koi aur room number boliye.`
      );
    }
  }, [roomValidationError, speechLanguage, dispatch]);
  
// const handleFinalTranscript = async (command, alternatives = []) => {
//   if (!command?.trim() || !assistantActiveRef.current) {
//     return;
//   }

  
// // STEP: Check-In command identify karo
// const normalizedCommand = command.toLowerCase().trim();

// const checkinKeywords = [
//   "check in",
//   "check-in",
//   "checkin",
//   "चेक इन",
//   "चेकइन",
// ];

// const isCheckinCommand = checkinKeywords.some((word) =>
//   normalizedCommand.includes(word)
// );

// // User ne Check-In command di
// if (isCheckinCommand && !checkinStep) {
//   setCheckinStep("waiting_room");

//   const reply =
//     speechLanguage === "en-IN"
//       ? "Please tell me the room number."
//       : "Kripya room number bataiye.";

//   setAssistantReply(reply);

//   Speech.speak(reply, {
//     language: speechLanguage,
//   });

//   return;
// }

// // Assistant room number ka wait kar raha hai
// if (checkinStep === "waiting_room") {
//   // Transcript se room number nikalo
//   const roomMatch = command.match(/\d+/);

//   if (!roomMatch) {
//     const reply =
//       speechLanguage === "en-IN"
//         ? "I could not understand the room number. Please say it again."
//         : "Room number samajh nahi aaya. Kripya dobara boliye.";

//     setAssistantReply(reply);

//     Speech.speak(reply, {
//       language: speechLanguage,
//     });

//     return;
//   }

//   const roomNo = roomMatch[0];

//   dispatch(
//     voiceCheckinActions.requestRoom(roomNo)
//   );
//   setCheckinStep("waiting_modal");
//   const reply =
//     speechLanguage === "en-IN"
//       ? `Opening check-in for room ${roomNo}.`
//       : `Room number ${roomNo} ka Check-In open kar raha hoon.`;

//   setAssistantReply(reply);

//   Speech.speak(reply, {
//     language: speechLanguage,
//   });

//   return;
// }
//   setTranscript(command);
//   setProcessing(true);

//   try {
//     // STEP 1: First check local commands
//     const localResponse = findLocalVoiceCommand(
//       command,
//       availableScreens,
//       speechLanguage
//     );

//     // STEP 2: If local command is not matched, call Gemini
//     const response =
//       localResponse ||
//       await processVoiceCommand(command, availableScreens,speechLanguage);

//     if (!assistantActiveRef.current) {
//       return;
//     }

//     const reply =
//       response.reply || "Command process ho gayi.";

//     // STEP 3: Screen not available
//     if (response.action === "UNAVAILABLE") {
//       setAssistantReply(reply);

//       Speech.speak(reply, {
//         language: speechLanguage,
//       });

//       return;
//     }

//     // STEP 4: Navigation
//     if (response.action === "NAVIGATE") {
//       const navigationSuccess = executeVoiceAction(
//         response,
//         navigation,
//         availableScreens
//       );

//       if (!navigationSuccess) {
//         throw new Error(
//           "Navigation failed. Drawer navigation ref check karein."
//         );
//       }

//       setAssistantReply(reply);

//       assistantActiveRef.current = false;

//       Speech.speak(reply, {
//         language: speechLanguage,
//       });

//       dispatch(
//         voiceToggleActions.voiceAssistToggle()
//       );

//       return;
//     }

//     // STEP 5: Unknown command
//     setAssistantReply(reply);

//     Speech.speak(reply, {
//       language: speechLanguage,
//     });

//   } catch (error) {
//     console.log("Voice command error:", error);

//     if (assistantActiveRef.current) {
//       const errorMessage =
//         "Command process nahi ho payi. Dobara try karein.";

//       setAssistantReply(errorMessage);

//       Speech.speak(errorMessage, {
//         language: speechLanguage,
//       });
//     }

//   } finally {
//     setProcessing(false);
//   }
// };


const handleFinalTranscript = async (command, alternatives = []) => {
  if (!command?.trim() || !assistantActiveRef.current) {
    return;
  }

  const activeStep = checkinStepRef.current || checkinStep;
  const normalizedCommand = command.toLowerCase().trim();

  // STEP 1: Advance Booking & Booking command identify
  const advanceBookingKeywords = [
    "advance booking karna",
    "advance booking karni",
    "advance booking karo",
    "advance booking",
    "advance book",
    "एडवांस बुकिंग करना",
    "एडवांस बुकिंग करनी",
    "एडवांस बुकिंग करो",
    "एडवांस बुकिंग",
    "एडवांस बुक",
  ];

  const bookingKeywords = [
    "booking karna",
    "booking karni",
    "booking karo",
    "booking",
    "book karna",
    "book karo",
    "book room",
    "room book",
    "बुकिंग करना",
    "बुकिंग करनी",
    "बुकिंग करो",
    "बुकिंग",
    "बुक करना",
    "बुक करो",
  ];

  const candidateCommands = [normalizedCommand, ...alternatives.map((alt) => String(alt || "").toLowerCase().trim())];
  const isAdvanceBookingCommand = candidateCommands.some((candidate) =>
    advanceBookingKeywords.some((word) => candidate.includes(word))
  );
  const isBookingCommand =
    !isAdvanceBookingCommand &&
    candidateCommands.some((candidate) =>
      bookingKeywords.some((word) => candidate.includes(word))
    );

  const maintenanceKeywords = [
    "maintenance",
    "maintenace",
    "मेंटेनेंस",
    "मेनटेनेंस",
    "मेंटेनंस",
  ];
  const isMaintenanceCommand =
    !isAdvanceBookingCommand &&
    !isBookingCommand &&
    candidateCommands.some((candidate) =>
      maintenanceKeywords.some((word) => candidate.includes(word))
    );

  // Start Maintenance flow
  if (isMaintenanceCommand && !activeStep) {
    setCheckinStep("waiting_maintenance_floor");
    speakAndListen(
      speechLanguage === "en-IN"
        ? "Which floor's maintenance would you like to open?"
        : "Kaun se floor ka maintenance open karna hai?"
    );
    return;
  }

  // Maintenance STEP 2: Wait for Floor Name
  if (activeStep === "waiting_maintenance_floor") {
    const matchedFloor = findMatchedFloor(command, hotelDetailSelector?.room);

    if (!matchedFloor) {
      speakAndListen(
        speechLanguage === "en-IN"
          ? "This floor does not exist. Please say an existing floor name."
          : "Ye floor exist nahi karta. Please existing floor ka naam boliye."
      );
      return;
    }

    if (!navigation || typeof navigation.navigate !== "function") {
      speakAndListen(
        speechLanguage === "en-IN"
          ? "Unable to open maintenance page right now."
          : "Maintenance page open nahi ho pa raha hai."
      );
      return;
    }

    const reply =
      speechLanguage === "en-IN"
        ? `Opening ${matchedFloor.displayName} Maintenance.`
        : `${matchedFloor.displayName} Maintenance open ho raha hai.`;

    setAssistantReply(reply);
    assistantActiveRef.current = false;
    keepSpeechOnUnmountRef.current = true;
    clearRestartTimer();

    try {
      ExpoSpeechRecognitionModule.stop();
    } catch (error) {}

    navigation.navigate("MaintenancePage", {
      formData: matchedFloor.floorRooms,
      heading: `${matchedFloor.displayName} Maintenance`,
      title: `${matchedFloor.displayName} Maintenance`,
      titles: matchedFloor.displayName,
      profileName: profile?.name,
      post: profile?.post,
    });

    const speakLang = speechLanguage;
    setTimeout(() => {
      speakWithLanguageFallback(reply, speakLang);
    }, 250);

    dispatch(voiceToggleActions.voiceAssistToggle());
    return;
  }

  // STEP 2A: Start Advance Booking flow
  if (isAdvanceBookingCommand && !activeStep) {
    advanceDateRef.current = "";
    setCheckinStep("waiting_advance_date");

    const reply =
      speechLanguage === "en-IN"
        ? "Please tell me the advance booking date."
        : "Please advance booking ki date bataiye.";

    speakAndListen(reply);
    return;
  }

  // STEP 2B: Start Booking / Check-In flow
  if (isBookingCommand && !activeStep) {
    setCheckinStep("waiting_room");

    const reply =
      speechLanguage === "en-IN"
        ? "Please tell me the room number."
        : "Please room number bataiye.";

    speakAndListen(reply);
    return;
  }

  // Advance Booking STEP 2: Wait for Date
  if (activeStep === "waiting_advance_date") {
    const parsed = parseSpokenDate(command);

    if (!parsed) {
      speakAndListen(
        speechLanguage === "en-IN"
          ? "I could not understand the date. Please say the date again."
          : "Date samajh nahi aayi. Please sahi date dobara bataiye."
      );
      return;
    }

    if (parsed.error === "PAST_DATE") {
      speakAndListen(
        speechLanguage === "en-IN"
          ? "Please tell me today's date or a future date for advance booking."
          : "Advance booking ke liye aaj ya aane wali date bataiye."
      );
      return;
    }

    advanceDateRef.current = parsed.date;
    dispatch(voiceCheckinActions.setAdvanceDateRequest(parsed.date));
    setCheckinStep("waiting_advance_room");

    speakAndListen(
      speechLanguage === "en-IN"
        ? "Please tell me the room number."
        : "Please room number bataiye."
    );
    return;
  }

  // Advance Booking STEP 3: Wait for Room Number
  if (activeStep === "waiting_advance_room") {
    const roomMatch = command.match(/\d+/);

    if (!roomMatch) {
      speakAndListen(
        speechLanguage === "en-IN"
          ? "I could not understand the room number. Please say it again."
          : "Room number samajh nahi aaya. Please dobara boliye."
      );
      return;
    }

    const roomNo = roomMatch[0];

    const allRooms = hotelDetailSelector?.room
      ? Object.values(hotelDetailSelector.room).flatMap((floorRooms) =>
          floorRooms && typeof floorRooms === "object"
            ? Object.values(floorRooms)
            : []
        )
      : [];

    const roomExists =
      allRooms.length === 0 ||
      allRooms.some(
        (room) => String(room?.number).trim() === String(roomNo).trim()
      );

    if (!roomExists) {
      speakAndListen(
        speechLanguage === "en-IN"
          ? "This room does not exist. Please say an existing room number."
          : "Ye room exist nahi karta. Aap existing room mein se boliye."
      );
      return;
    }

    setCheckinStep("waiting_advance_modal");
    dispatch(
      voiceCheckinActions.requestAdvanceRoom({
        roomNo,
        date: advanceDateRef.current,
      })
    );
    return;
  }

  // STEP 3: Wait for room number
  if (activeStep === "waiting_room") {
    const roomMatch = command.match(/\d+/);

    if (!roomMatch) {
      const reply =
        speechLanguage === "en-IN"
          ? "I could not understand the room number. Please say it again."
          : "Room number samajh nahi aaya. Please dobara boliye.";

      speakAndListen(reply);
      return;
    }

    const roomNo = roomMatch[0];

    const allRooms = hotelDetailSelector?.room
      ? Object.values(hotelDetailSelector.room).flatMap((floorRooms) =>
          floorRooms && typeof floorRooms === "object"
            ? Object.values(floorRooms)
            : []
        )
      : [];

    const roomExists =
      allRooms.length === 0 ||
      allRooms.some(
        (room) => String(room?.number).trim() === String(roomNo).trim()
      );

    if (!roomExists) {
      speakAndListen(
        speechLanguage === "en-IN"
          ? "This room does not exist. Please say an existing room number."
          : "Ye room exist nahi karta. Aap existing room mein se boliye."
      );
      return;
    }

    setCheckinStep("waiting_modal");

    dispatch(voiceCheckinActions.requestRoom(roomNo));

    return;
  }

  // STEP 4: Close assistant when user says Close
  if (
    activeStep &&
    ["close", "बंद करो", "बंद", "band karo"].some((word) =>
      normalizedCommand.includes(word)
    )
  ) {
    closeAssistant();
    return;
  }

  if (activeStep === "waiting_primary_id_type") {
    speakAndListen(
      speechLanguage === "en-IN"
        ? "Please select the ID Type from the dropdown."
        : "Please dropdown se ID Type select kijiye."
    );
    return;
  }
  
  if (activeStep === "waiting_extra_id_type") {
    speakAndListen(
      speechLanguage === "en-IN"
        ? `Please select the ID Type for extra guest ${extraGuestIndex + 1}.`
        : `Extra guest ${extraGuestIndex + 1} ka ID Type select kijiye.`
    );
    return;
  }

  if (activeStep === "waiting_non_mandatory_confirmation") {
    const noKeywords = [
      "no",
      "nope",
      "nah",
      "nahi",
      "nahin",
      "nhi",
      "nai",
      "nae",
      "na",
      "not",
      "skip",
      "next",
      "chhod",
      "mat",
      "direct",
      "cancel",
      "नो",
      "नौ",
      "नहीं",
      "नही",
      "ना",
      "न",
      "स्किप",
      "छोड़",
      "छोड़",
      "मत",
      "डायरेक्ट",
    ];

    const yesKeywords = [
      "yes",
      "yeah",
      "yep",
      "yup",
      "yas",
      "yesh",
      "sure",
      "ok",
      "okay",
      "ha",
      "haa",
      "haan",
      "han",
      "ji",
      "haan ji",
      "han ji",
      "yes please",
      "यस",
      "येस",
      "यश",
      "याश",
      "एस",
      "ऐस",
      "हां",
      "हाँ",
      "हा",
      "ह",
      "जी",
      "जी हां",
      "जी हाँ",
      "हां जी",
      "हाँ जी",
      "ओके",
      "ठीक है",
      "बताना",
      "batana",
      "boliye",
      "बोलिए",
      "batao",
      "बताओ",
      "बताइए",
      "bataunga",
    ];

    const candidates =
      Array.isArray(alternatives) && alternatives.length > 0
        ? alternatives
        : [command];

    let isNo = false;
    let isYes = false;

    for (const candidate of candidates) {
      const cleanCmd = String(candidate || "")
        .normalize("NFC")
        .replace(/[.,!?;:'"’‘।]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .toLowerCase();
      const cmdTokens = cleanCmd ? cleanCmd.split(" ") : [];
      const hasExactToken = (list) =>
        list.some((w) =>
          w.includes(" ") ? cleanCmd.includes(w) : cmdTokens.includes(w)
        );

      const matchedNo = hasExactToken(noKeywords);
      const matchedYes = !matchedNo && hasExactToken(yesKeywords);

      if (matchedNo) {
        isNo = true;
        break;
      }
      if (matchedYes) {
        isYes = true;
        break;
      }
    }

    if (isYes) {
      const relationIndex = checkinFields.findIndex(
        (item) => item.field === "relation"
      );
      askNextMainField(relationIndex);
      return;
    }

    if (isNo) {
      dispatch(
        voiceCheckinActions.submitFieldAnswer([
          { field: "relation", value: "NA" },
          { field: "customerOccupation", value: "NA" },
          { field: "customerDestination", value: "NA" },
          { field: "reasonToStay", value: "NA" },
        ])
      );

      setCheckinStep("waiting_checkInDate");
      dispatch(
        voiceCheckinActions.setActiveField({
          field: "checkInDate",
        })
      );

      speakAndListen(
        speechLanguage === "en-IN"
          ? "Please select the Check-In Date."
          : "Please Check-In Date select kijiye."
      );
      return;
    }

    speakAndListen(
      speechLanguage === "en-IN"
        ? "Please say Yes to provide details, or No to go directly to Check-In Date."
        : "Please Yes boliye details batane ke liye, ya No boliye direct Check-In Date par jaane ke liye."
    );
    return;
  }

  if (activeStep?.startsWith("waiting_checkIn") ||
    activeStep?.startsWith("waiting_checkOut") ||
    activeStep === "waiting_personalCheckOutTime") {

  const currentPicker = dateTimeSteps.find(
    (item) => item.step === activeStep
  );

  if (currentPicker) {
    speakAndListen(
      speechLanguage === "en-IN"
        ? currentPicker.questionEnglish
        : currentPicker.questionHindi
    );
  }

  return;
}

  // EXTRA GUEST FIELD ANSWERS
if (activeStep?.startsWith("waiting_extra_")) {

  const extraFieldName = activeStep.replace(
    "waiting_extra_",
    ""
  );

  const extraFieldIndex = extraGuestFields.findIndex(
    (item) => item.field === extraFieldName
  );

  if (extraFieldIndex !== -1) {

    const currentExtraField = extraGuestFields[extraFieldIndex];
    let answer = command.trim();

    // Extra guest ka mobile number: spaces aur special characters remove
    if (currentExtraField.field === "customerPhoneNumber") {
      answer = answer.replace(/\D/g, "");
    }
    
    // Extra guest ka email: English format aur spaces remove
    if (currentExtraField.field === "customerEmail") {
      answer = answer
        .toLowerCase()
        .replace(/\s+at\s+/gi, "@")
        .replace(/\s+dot\s+/gi, ".")
        .replace(/\s+/g, "");
    }

    // Extra guest ki ID Details: alphanumeric English uppercase
    if (currentExtraField.field === "customerIdDetails") {
      answer = cleanIdDetails(answer);
    }

    dispatch(
      voiceCheckinActions.submitFieldAnswer({
        field: `extraCustomers[${extraGuestIndex}].${currentExtraField.field}`,
        value: answer,
      })
    );

    // Mobile number ke baad manually ID Type select karwana hai
    if (currentExtraField.field === "customerPhoneNumber") {

      setCheckinStep("waiting_extra_id_type");
      dispatch(
        voiceCheckinActions.setActiveField({
          field: "customerIdProof",
          guestType: "extra",
          index: extraGuestIndex,
        })
      );

      speakAndListen(
        speechLanguage === "en-IN"
          ? `Please select the ID Type for extra guest ${extraGuestIndex + 1}.`
          : `Extra guest ${extraGuestIndex + 1} ka ID Type dropdown se select kijiye.`
      );

      return;
    }

    // Current guest ke aur fields pending hain
    if (extraFieldIndex < extraGuestFields.length - 1) {

      askExtraGuestField(
        extraGuestIndex,
        extraFieldIndex + 1
      );

      return;
    }

    // Current guest complete ho gaya
    const nextGuestIndex = extraGuestIndex + 1;

    if (nextGuestIndex < totalGuestsRef.current - 1) {

      setExtraGuestIndex(nextGuestIndex);

      askExtraGuestField(nextGuestIndex, 0);

      return;
    }

    // Sabhi extra guests complete
    askNonMandatoryConfirmation();

    return;
  }
}

  // ADVANCE BOOKING FIELD ANSWERS
  const currentAdvanceFieldIndex = advanceBookingFields.findIndex(
    (item) => item.step === activeStep
  );

  if (currentAdvanceFieldIndex !== -1) {
    const currentAdvField = advanceBookingFields[currentAdvanceFieldIndex];
    let answer = command.trim();

    if (currentAdvField.field === "customerName") {
      if (answer.length < 2 || answer.length > 50) {
        speakAndListen(
          speechLanguage === "en-IN"
            ? "Full name must be between 2 and 50 characters. Please say it again."
            : "Full name kam se kam 2 aur 50 letters ke beech hona chahiye. Please dobara bataiye."
        );
        return;
      }
    }

    if (currentAdvField.field === "customerAddress") {
      if (answer.length < 2) {
        speakAndListen(
          speechLanguage === "en-IN"
            ? "Address must be at least 2 characters. Please say it again."
            : "Address kam se kam 2 letters ka hona chahiye. Please dobara bataiye."
        );
        return;
      }
    }

    if (currentAdvField.field === "customerPhoneNumber") {
      answer = answer.replace(/\D/g, "");
      if (answer.length < 2) {
        speakAndListen(
          speechLanguage === "en-IN"
            ? "Please say a valid mobile number."
            : "Please sahi mobile number dobara bataiye."
        );
        return;
      }
    }

    if (currentAdvField.field === "customerEmail") {
      answer = answer
        .toLowerCase()
        .replace(/\s+at\s+/gi, "@")
        .replace(/\s+dot\s+/gi, ".")
        .replace(/\s+/g, "");
      if (answer.length < 2) {
        speakAndListen(
          speechLanguage === "en-IN"
            ? "Please say a valid email."
            : "Please sahi email dobara bataiye."
        );
        return;
      }
    }

    if (
      currentAdvField.field === "totalPayment" ||
      currentAdvField.field === "advancePayment"
    ) {
      const parsedAmount = parseSpokenAmount(answer);
      if (parsedAmount === null || parsedAmount.length < 2) {
        speakAndListen(
          speechLanguage === "en-IN"
            ? "I could not understand the amount. Please say a valid amount in numbers."
            : "Amount samajh nahi aaya. Please sahi amount numbers mein dobara bataiye."
        );
        return;
      }
      answer = parsedAmount;
    }

    if (currentAdvField.field === "executiveName") {
      if (answer.length < 2 || answer.length > 50) {
        speakAndListen(
          speechLanguage === "en-IN"
            ? "Front desk executive name must be between 2 and 50 characters. Please say it again."
            : "Front desk executive ka name kam se kam 2 letters ka hona chahiye. Please dobara bataiye."
        );
        return;
      }
    }

    dispatch(
      voiceCheckinActions.submitFieldAnswer({
        field: currentAdvField.field,
        value: answer,
      })
    );

    const nextAdvField = advanceBookingFields[currentAdvanceFieldIndex + 1];
    if (nextAdvField) {
      setCheckinStep(nextAdvField.step);
      dispatch(
        voiceCheckinActions.setActiveField({
          field: nextAdvField.field,
        })
      );
      speakAndListen(
        speechLanguage === "en-IN"
          ? nextAdvField.questionEnglish
          : nextAdvField.questionHindi
      );
    } else {
      setCheckinStep("completed");
      speakAndListen(
        speechLanguage === "en-IN"
          ? "All advance booking details have been filled. Please tap the Book button to confirm the booking."
          : "Advance booking ki saari details fill ho gayi hain. Book button par click karke booking confirm kariye."
      );
    }
    return;
  }

  // STEP 5: Check-In field answer
  const currentFieldIndex = checkinFields.findIndex(
    (item) => item.step === activeStep
  );

  if (currentFieldIndex !== -1) {
    const currentField = checkinFields[currentFieldIndex];

    let answer = command.trim();
    // Email ko English format mein clean karo
if (currentField.field === "customerEmail") {
  answer = answer
    .toLowerCase()
    .replace(/\s+at\s+/gi, "@")
    .replace(/\s+dot\s+/gi, ".")
    .replace(/\s+/g, "");
}

// Mobile number se spaces aur other characters hatao
if (currentField.field === "customerPhoneNumber") {
  answer = answer.replace(/\D/g, "");
}

// ID Details ko alphanumeric English uppercase format mein clean karo
if (currentField.field === "customerIdDetails") {
  answer = cleanIdDetails(answer);
}

// Amount fields ko Hindi/English words ya mixed format se clean numbers mein convert karo
if (
  currentField.field === "totalPayment" ||
  currentField.field === "paymentPaid"
) {
  const parsedAmount = parseSpokenAmount(answer);
  if (parsedAmount === null) {
    speakAndListen(
      speechLanguage === "en-IN"
        ? "I could not understand the amount. Please say the amount in numbers."
        : "Amount samajh nahi aaya. Please numbers mein dobara bataiye."
    );
    return;
  }
  answer = parsedAmount;
}

    const optionalFields = [
      "relation",
      "customerOccupation",
      "customerDestination",
      "reasonToStay",
    ];
    
    const skipKeywords = [
      "skip",
      "skip karo",
      "skip it",
      "छोड़ दो",
      "छोड़ दीजिए",
      "नहीं बताना",
      "nahi batana",
      "mat batana",
      "not applicable",
      "not required",
      "no need",
      "n a",
      "na",
      "एन ए",
      "ना",
      "नहीं",
    ];
    
    const normalizedTokens = normalizedCommand
      .replace(/[.,!?;:'"’‘।]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .split(" ");

    const isSkipAnswer = skipKeywords.some((word) =>
      word.includes(" ")
        ? normalizedCommand.includes(word)
        : normalizedTokens.includes(word)
    );
    
    if (
      optionalFields.includes(currentField.field) &&
      isSkipAnswer
    ) {
      answer = "NA";
    }

// Special handling: total guests (type karna hai)
if (currentField.field === "totalCustomer") {
  speakAndListen(
    speechLanguage === "en-IN"
      ? "Please type the total number of guests."
      : "Total kitne guests hain type karo."
  );
  return;
}

    dispatch(
      voiceCheckinActions.submitFieldAnswer({
        field: currentField.field,
        value: answer,
      })
    );

    if (currentField.field === "customerCity") {
      setCheckinStep("waiting_primary_id_type");
      dispatch(
        voiceCheckinActions.setActiveField({
          field: "customerIdProof",
        })
      );
    
      speakAndListen(
        speechLanguage === "en-IN"
          ? "Please select the customer's ID Type from the dropdown."
          : "Please customer ka ID Type dropdown se select kijiye."
      );
    
      return;
    }
    if (
      currentField.field === "totalCustomer" &&
      totalGuestsRef.current > 1
    ) {
      askExtraGuestField(0, 0);
      return;
    }

    if (currentField.field === "reasonToStay") {
      setCheckinStep("waiting_checkInDate");
      dispatch(
        voiceCheckinActions.setActiveField({
          field: "checkInDate",
        })
      );

      speakAndListen(
        speechLanguage === "en-IN"
          ? "Please select the Check-In Date."
          : "Please Check-In Date select kijiye."
      );

      return;
    }

    if (currentField.field === "totalPayment") {
      setCheckinStep("waiting_paymentPaid");
      dispatch(
        voiceCheckinActions.setActiveField({
          field: "paymentPaid",
        })
      );

      speakAndListen(
        speechLanguage === "en-IN"
          ? "How much payment has been paid?"
          : "Kitna payment paid hua hai?"
      );

      return;
    }

    if (currentField.field === "paymentPaid") {
      setCheckinStep("completed");
      dispatch(
        voiceCheckinActions.setActiveField({
          field: "customerSignature",
        })
      );

      speakAndListen(
        speechLanguage === "en-IN"
          ? "All customer details have been filled. Please get the customer's signature and proceed with Check In."
          : "Customer ki saari details fill ho gayi hain. Customer se signature karaiye aur Check In kariye."
      );

      return;
    }
    const nextField = checkinFields[currentFieldIndex + 1];

    if (nextField) {
      setCheckinStep(nextField.step);
      dispatch(
        voiceCheckinActions.setActiveField({
          field: nextField.field,
        })
      );

      const reply =
        speechLanguage === "en-IN"
          ? nextField.questionEnglish
          : nextField.questionHindi;

      speakAndListen(reply);
    } else {
      setCheckinStep("completed");
      dispatch(
        voiceCheckinActions.setActiveField({
          field: "customerSignature",
        })
      );

      const reply =
        speechLanguage === "en-IN"
          ? "All customer details have been filled. Please get the customer's signature and proceed with Check In."
          : "Customer ki saari details fill ho gayi hain. Customer se signature karaiye aur Check In kariye.";

      speakAndListen(reply);
    }

    return;
  }

  // STEP 6: Normal voice navigation
  setTranscript(command);
  setProcessing(true);

  try {
    const localResponse = findLocalVoiceCommand(
      command,
      availableScreens,
      speechLanguage
    );

    const response =
      localResponse ||
      await processVoiceCommand(
        command,
        availableScreens,
        speechLanguage
      );

    if (!assistantActiveRef.current) {
      return;
    }

    const reply =
      response.reply || "Command process ho gayi.";

    if (response.action === "UNAVAILABLE") {
      setAssistantReply(reply);

      speakWithLanguageFallback(reply, speechLanguage);

      return;
    }

    if (response.action === "NAVIGATE") {
      const navigationSuccess = executeVoiceAction(
        response,
        navigation,
        availableScreens
      );

      if (!navigationSuccess) {
        throw new Error("Navigation failed.");
      }

      setAssistantReply(reply);

      assistantActiveRef.current = false;
      keepSpeechOnUnmountRef.current = true;
      clearRestartTimer();

      try {
        ExpoSpeechRecognitionModule.stop();
      } catch (error) {}

      const speakLang = speechLanguage;
      setTimeout(() => {
        speakWithLanguageFallback(reply, speakLang);
      }, 250);

      dispatch(voiceToggleActions.voiceAssistToggle());

      return;
    }

    setAssistantReply(reply);

    speakWithLanguageFallback(reply, speechLanguage);

  } catch (error) {
    console.log("Voice command error:", error);

    if (assistantActiveRef.current) {
      const errorMessage =
        "Command process nahi ho payi. Dobara try karein.";

      setAssistantReply(errorMessage);

      speakWithLanguageFallback(errorMessage, speechLanguage);
    }

  } finally {
    setProcessing(false);
  }
};

useSpeechRecognitionEvent("start", () => {
  clearRestartTimer();
  sessionHadErrorRef.current = false;
  nomatchHandledRef.current = false;
  recognitionActiveRef.current = true;
  recognitionStartingRef.current = false;
  setRecognizing(true);
});

useSpeechRecognitionEvent("end", () => {
  recognitionActiveRef.current = false;
  recognitionStartingRef.current = false;
  setRecognizing(false);

  // Recognition completely end hone ke baad hi TTS start hoga
  if (pendingReplyRef.current) {
    const reply = pendingReplyRef.current;
    pendingReplyRef.current = null;

    setTimeout(() => {
      if (assistantActiveRef.current) {
        playAssistantReply(reply);
      }
    }, 300);
    return;
  }

  // Agar session error se end hua hai to error handler retry handle karega (duplicate loop avoid)
  if (sessionHadErrorRef.current) {
    sessionHadErrorRef.current = false;
    return;
  }

  // Non-mandatory confirmation par jab tak user Yes ya No na bole, listening active rakhein
  if (
    assistantActiveRef.current &&
    checkinStepRef.current === "waiting_non_mandatory_confirmation" &&
    !commandHandledRef.current &&
    !isSpeakingRef.current
  ) {
    scheduleListening(500);
  }
});

useSpeechRecognitionEvent("result", (event) => {
  const results = event.results || [];
  const text = results[0]?.transcript || "";
  const alternatives = results.map((r) => r?.transcript).filter(Boolean);

  if (text) {
    networkRetryCountRef.current = 0;
    noSpeechRetryCountRef.current = 0;
    setTranscript(text);

    if (event.isFinal && !commandHandledRef.current) {
      commandHandledRef.current = true;
      handleFinalTranscript(text, alternatives);
    }
  }
});

useSpeechRecognitionEvent("nomatch", () => {
  nomatchHandledRef.current = true;
  recognitionActiveRef.current = false;
  recognitionStartingRef.current = false;
  setRecognizing(false);
  retryActiveStepOnNoResult(600);
});

useSpeechRecognitionEvent("error", (event) => {

  // Manual selection ya ID type dropdown selection ya total guests type ya date-time pickers ke time recognition error ignore karo
  if (
    manualSelectionActive ||
    manualSelectionRef.current ||
    checkinStepRef.current === "waiting_primary_id_type" ||
    checkinStepRef.current === "waiting_extra_id_type" ||
    checkinStepRef.current === "waiting_totalCustomer" ||
    checkinStepRef.current === "waiting_checkInDate" ||
    checkinStepRef.current === "waiting_checkInTime" ||
    checkinStepRef.current === "waiting_checkOutDate" ||
    checkinStepRef.current === "waiting_personalCheckOutTime"
  ) {
    console.log(
      "Manual/Dropdown/Type/Picker selection ke time recognition error ignored:",
      event.error,
      event.message
    );
    return;
  }

  sessionHadErrorRef.current = true;
  recognitionActiveRef.current = false;
  recognitionStartingRef.current = false;
  setRecognizing(false);

  if (pendingReplyRef.current || isSpeakingRef.current) {
    return;
  }

  // Non-mandatory confirmation par no-speech / timeout aane par dobara listen karein
  if (checkinStepRef.current === "waiting_non_mandatory_confirmation") {
    if (
      event.error === "no-speech" ||
      event.error === "no_match" ||
      event.error === "speech-timeout" ||
      event.message?.toLowerCase().includes("no speech")
    ) {
      scheduleListening(500);
      return;
    }
  }

  const isNoSpeechError =
    event.error === "no-speech" ||
    event.error === "no_match" ||
    event.error === "speech-timeout" ||
    event.message?.toLowerCase().includes("no speech");

  if (isNoSpeechError) {
    if (!nomatchHandledRef.current) {
      retryActiveStepOnNoResult(600);
    }
    return;
  }

  if (event.error === "busy" && retryActiveStepOnNoResult(750)) {
    return;
  }

  if (
    event.error === "aborted" ||
    !assistantActiveRef.current
  ) {
    return;
  }

  console.log(
    "Speech Recognition Error:",
    event.error,
    event.message
  );

  // Network / Server disconnected error: backoff ke saath limited retry, infinite loop nahi
  if (event.error === "network") {
    networkRetryCountRef.current += 1;

    if (networkRetryCountRef.current <= 2) {
      scheduleListening(1200);
      return;
    }

    networkRetryCountRef.current = 0;
    setAssistantReply(
      speechLanguage === "en-IN"
        ? "Network disconnected. Please check internet and tap here to speak."
        : "Network disconnect ho gaya hai. Internet check karke is box par tap karein."
    );
    return;
  }

  if (checkinStepRef.current === "waiting_non_mandatory_confirmation") {
    scheduleListening(700);
    return;
  }

  // Optional field par speech detect nahi hui to dobara poochho
  if (
    [
      "waiting_relation",
      "waiting_customerOccupation",
      "waiting_customerDestination",
      "waiting_reasonToStay",
    ].includes(checkinStepRef.current)
  ) {
    const currentField = checkinFields.find(
      (item) => item.step === checkinStepRef.current
    );

    if (currentField) {
      setTimeout(() => {
        if (assistantActiveRef.current) {
          speakAndListen(
            speechLanguage === "en-IN"
              ? `${currentField.questionEnglish} You can also say skip.`
              : `${currentField.questionHindi} Aap skip bhi bol sakte hain.`
          );
        }
      }, 500);
    }

    return;
  }

  Alert.alert(
    "Voice Recognition Error",
    event.message || event.error
  );
});
const startListening = async () => {
  try {
    clearRestartTimer();

    if (
      recognitionActiveRef.current ||
      recognitionStartingRef.current ||
      isSpeakingRef.current ||
      pendingReplyRef.current ||
      !assistantActiveRef.current ||
      (manualSelectionRef.current &&
        checkinStepRef.current !== "waiting_non_mandatory_confirmation") ||
      checkinStepRef.current === "waiting_primary_id_type" ||
      checkinStepRef.current === "waiting_extra_id_type" ||
      checkinStepRef.current === "waiting_totalCustomer" ||
      checkinStepRef.current === "waiting_checkInDate" ||
      checkinStepRef.current === "waiting_checkInTime" ||
      checkinStepRef.current === "waiting_checkOutDate" ||
      checkinStepRef.current === "waiting_personalCheckOutTime" ||
      checkinStepRef.current === "completed"
    ) {
      return;
    }

    const permission =
      await ExpoSpeechRecognitionModule.requestPermissionsAsync();

    if (!permission.granted) {
      Alert.alert(
        "Permission Required",
        "Voice assistant use karne ke liye microphone permission allow karein."
      );
      return;
    }

    commandHandledRef.current = false;
    sessionHadErrorRef.current = false;
    setTranscript("");

    await stopAssistantSpeech();

    recognitionStartingRef.current = true;

    const currentStep = checkinStepRef.current || checkinStep;
    const isEnglishOnlyField =
      currentStep === "waiting_customerEmail" ||
      currentStep === "waiting_advance_customerEmail" ||
      currentStep === "waiting_extra_customerEmail" ||
      currentStep === "waiting_customerIdDetails" ||
      currentStep === "waiting_extra_customerIdDetails";
  
    const recognitionOptions = {
      lang: isEnglishOnlyField ? "en-IN" : speechLanguage,
      interimResults: false,
      continuous: false,
      maxAlternatives: 5,
    };

    if (currentStep === "waiting_non_mandatory_confirmation") {
      recognitionOptions.contextualStrings = [
        "yes",
        "no",
        "haan",
        "nahi",
        "यस",
        "येस",
        "नो",
        "हाँ",
        "नहीं",
      ];
    }

    ExpoSpeechRecognitionModule.start(recognitionOptions);

  } catch (error) {
    recognitionStartingRef.current = false;
    console.log("Speech recognition error:", error);
  }
};


const playAssistantReply = (reply) => {
  clearRestartTimer();
  const currentToken = ++speechTokenRef.current;
  isSpeakingRef.current = true;

  const resumeAfterSpeech = () => {
    // Completed step par message bolne ke baad assistant automatic close ho jaye
    if (checkinStepRef.current === "completed") {
      setTimeout(() => {
        closeAssistant();
      }, 500);
      return;
    }

    // Dropdown se ID type select karne, Number of guests type karne, ya Date/Time pickers ke time listening start mat karo, waiting me raho
    if (
      checkinStepRef.current === "waiting_primary_id_type" ||
      checkinStepRef.current === "waiting_extra_id_type" ||
      checkinStepRef.current === "waiting_totalCustomer" ||
      checkinStepRef.current === "waiting_checkInDate" ||
      checkinStepRef.current === "waiting_checkInTime" ||
      checkinStepRef.current === "waiting_checkOutDate" ||
      checkinStepRef.current === "waiting_personalCheckOutTime"
    ) {
      recognitionActiveRef.current = false;
      recognitionStartingRef.current = false;
      setRecognizing(false);
      return;
    }

    if (
      assistantActiveRef.current &&
      (!manualSelectionRef.current ||
        checkinStepRef.current === "waiting_non_mandatory_confirmation")
    ) {
      manualSelectionRef.current = false;
      scheduleListening(650);
    }
  };

  speakWithLanguageFallback(reply, speechLanguage, {
    onDone: () => {
      if (currentToken !== speechTokenRef.current) return;
      isSpeakingRef.current = false;
      resumeAfterSpeech();
    },

    onStopped: () => {
      if (currentToken !== speechTokenRef.current) return;
      isSpeakingRef.current = false;
    },

    onError: (error) => {
      if (currentToken !== speechTokenRef.current) return;
      isSpeakingRef.current = false;
      console.log("Speech error:", error);
      resumeAfterSpeech();
    },
  });
};

const speakAndListen = (reply) => {
  clearRestartTimer();
  networkRetryCountRef.current = 0;
  noSpeechRetryCountRef.current = 0;
  setAssistantReply(reply);
  setTranscript("");

  // Agar recognition abhi active hai,
  // to pehle usko stop hone do.
  if (
    recognitionActiveRef.current ||
    recognitionStartingRef.current
  ) {
    pendingReplyRef.current = reply;

    ExpoSpeechRecognitionModule.stop();
    return;
  }

  // Recognition active nahi hai to directly speak karo
  playAssistantReply(reply);
};


useEffect(() => {
  if (!pickerSelection || !modalOpened) return;

  const currentIndex = dateTimeSteps.findIndex(
    (item) => item.field === pickerSelection.field
  );

  dispatch(voiceCheckinActions.clearPickerSelection());

  if (currentIndex === -1) {
    return;
  }

  const nextField = dateTimeSteps[currentIndex + 1];

  if (nextField) {
    setCheckinStep(nextField.step);
    dispatch(
      voiceCheckinActions.setActiveField({
        field: nextField.field,
      })
    );

    speakAndListen(
      speechLanguage === "en-IN"
        ? nextField.questionEnglish
        : nextField.questionHindi
    );
  } else {
    // Date & Time pickers complete -> ask Total Amount
    setCheckinStep("waiting_totalPayment");
    dispatch(
      voiceCheckinActions.setActiveField({
        field: "totalPayment",
      })
    );

    speakAndListen(
      speechLanguage === "en-IN"
        ? "Please tell me the total amount."
        : "Total amount bataiye."
    );
  }
}, [
  pickerSelection,
  modalOpened,
  speechLanguage,
  dispatch,
]);

useEffect(() => {
  manualSelectionRef.current = manualSelectionActive;

  if (manualSelectionActive) {
    clearRestartTimer();
    speechTokenRef.current += 1;
    pendingReplyRef.current = null;
    isSpeakingRef.current = false;
    stopAssistantSpeech();

    try {
      ExpoSpeechRecognitionModule.stop();
    } catch (error) {
      console.log("Recognition pause:", error);
    }

    recognitionActiveRef.current = false;
    recognitionStartingRef.current = false;
    setRecognizing(false);

    return;
  }

  if (!manualSelectionActive && assistantActiveRef.current) {
    if (isSpeakingRef.current || pendingReplyRef.current) {
      return;
    }

    const activeStep = checkinStepRef.current || checkinStep;

    if (
      activeStep === "waiting_primary_id_type" ||
      activeStep === "waiting_extra_id_type" ||
      activeStep === "waiting_customerIdDetails" ||
      activeStep === "waiting_extra_customerIdDetails" ||
      activeStep === "waiting_totalCustomer" ||
      activeStep === "waiting_checkInDate" ||
      activeStep === "waiting_checkInTime" ||
      activeStep === "waiting_checkOutDate" ||
      activeStep === "waiting_personalCheckOutTime"
    ) {
      return;
    }

    if (activeStep === "waiting_non_mandatory_confirmation") {
      scheduleListening(300);
      return;
    }

    const currentField =
      checkinFields.find((item) => item.step === activeStep) ||
      advanceBookingFields.find((item) => item.step === activeStep);

    if (currentField) {
      setTimeout(() => {
        if (
          assistantActiveRef.current &&
          !isSpeakingRef.current &&
          !pendingReplyRef.current
        ) {
          speakAndListen(
            speechLanguage === "en-IN"
              ? currentField.questionEnglish
              : currentField.questionHindi
          );
        }
      }, 300);
    }
  }
}, [manualSelectionActive]);

useEffect(() => {
  if (!focusedField || (!modalOpened && !advanceModalOpened) || !assistantActiveRef.current) return;

  const data = focusedField.payload;
  dispatch(voiceCheckinActions.clearFocusedField());

  const currentStep = checkinStepRef.current || checkinStep;
  if (!currentStep) return;

  // 1. Extra guest field check:
  if (typeof data === "object" && data?.guestType === "extra") {
    const { field, index, idType } = data;
    const expectedStep = `waiting_extra_${field}`;
    // Sirf tab continue karo jab assistant CURRENTLY isi extra guest field aur index par ruka hua ho!
    if (currentStep === expectedStep && extraGuestIndex === index) {
      manualSelectionRef.current = false;
      dispatch(voiceCheckinActions.resumeAfterManualSelection());

      let reply;
      if (field === "customerIdDetails") {
        const idName =
          extraIdTypesRef.current[index] ||
          idType ||
          primaryIdTypeRef.current ||
          "ID";
        reply =
          speechLanguage === "en-IN"
            ? `Extra guest ${index + 1}, please tell me the ${idName} details.`
            : `Extra guest ${index + 1} ki ${idName} details bataiye.`;
      } else {
        const fObj = extraGuestFields.find((f) => f.field === field);
        if (fObj) {
          reply =
            speechLanguage === "en-IN"
              ? `Extra guest ${index + 1}, ${fObj.questionEnglish}`
              : `Extra guest ${index + 1} ${fObj.questionHindi}`;
        }
      }

      if (reply) {
        speakAndListen(reply);
      }
    }
    return;
  }

  // 2. Extra guest ID type dropdown check:
  if (
    currentStep === "waiting_extra_id_type" &&
    typeof data === "object" &&
    data?.field === "customerIdProof" &&
    data?.index === extraGuestIndex
  ) {
    manualSelectionRef.current = false;
    dispatch(voiceCheckinActions.resumeAfterManualSelection());

    const reply =
      speechLanguage === "en-IN"
        ? `Please select the ID Type for extra guest ${extraGuestIndex + 1} from the dropdown.`
        : `Extra guest ${extraGuestIndex + 1} ka ID Type dropdown se select kijiye.`;
    speakAndListen(reply);
    return;
  }

  const targetFieldName = typeof data === "string" ? data : data?.field;

  // 3. Primary ID Type dropdown check:
  if (
    currentStep === "waiting_primary_id_type" &&
    targetFieldName === "customerIdProof"
  ) {
    manualSelectionRef.current = false;
    dispatch(voiceCheckinActions.resumeAfterManualSelection());

    const reply =
      speechLanguage === "en-IN"
        ? "Please select the customer's ID Type from the dropdown."
        : "Please customer ka ID Type dropdown se select kijiye.";
    speakAndListen(reply);
    return;
  }

  // 4. Main guest & advance booking field check:
  // Sirf tab continue karo jab assistant CURRENTLY isi field par ruka hua ho!
  const currentCheckinField =
    checkinFields.find((item) => item.step === currentStep) ||
    advanceBookingFields.find((item) => item.step === currentStep);

  if (currentCheckinField && currentCheckinField.field === targetFieldName) {
    manualSelectionRef.current = false;
    dispatch(voiceCheckinActions.resumeAfterManualSelection());

    let reply;
    if (targetFieldName === "customerIdDetails") {
      const idName =
        primaryIdTypeRef.current ||
        (typeof data === "object" && data?.idType) ||
        "ID";
      reply =
        speechLanguage === "en-IN"
          ? `Please tell me the ${idName} details.`
          : `${idName} details bataiye.`;
    } else {
      reply =
        speechLanguage === "en-IN"
          ? currentCheckinField.questionEnglish
          : currentCheckinField.questionHindi;
    }

    speakAndListen(reply);
    return;
  }

  // Agar user ne kisi doosre text field ya already filled field par click kiya,
  // to assistant ko wahan jump nahi karwana hai - IGNORE IT!
}, [focusedField, modalOpened, advanceModalOpened, speechLanguage, checkinStep, extraGuestIndex, dispatch]);

useEffect(() => {
  if (!retryTrigger || (!modalOpened && !advanceModalOpened) || !assistantActiveRef.current) return;
  dispatch(voiceCheckinActions.clearRetryTrigger());

  manualSelectionRef.current = false;
  dispatch(voiceCheckinActions.resumeAfterManualSelection());

  const currentField =
    checkinFields.find((item) => item.step === checkinStep) ||
    advanceBookingFields.find((item) => item.step === checkinStep);

  if (currentField) {
    let reply;
    if (currentField.field === "customerIdDetails") {
      const idName = primaryIdTypeRef.current || "ID";
      reply =
        speechLanguage === "en-IN"
          ? `Please tell me the ${idName} details.`
          : `${idName} details bataiye.`;
    } else {
      reply =
        speechLanguage === "en-IN"
          ? currentField.questionEnglish
          : currentField.questionHindi;
    }
    speakAndListen(reply);
    return;
  }

  if (checkinStep?.startsWith("waiting_extra_")) {
    const fieldName = checkinStep.replace("waiting_extra_", "");
    let reply;
    if (fieldName === "customerIdDetails") {
      const idName =
        extraIdTypesRef.current[extraGuestIndex] ||
        primaryIdTypeRef.current ||
        "ID";
      reply =
        speechLanguage === "en-IN"
          ? `Extra guest ${extraGuestIndex + 1}, please tell me the ${idName} details.`
          : `Extra guest ${extraGuestIndex + 1} ki ${idName} details bataiye.`;
    } else {
      const fObj = extraGuestFields.find((f) => f.field === fieldName);
      if (fObj) {
        reply =
          speechLanguage === "en-IN"
            ? `Extra guest ${extraGuestIndex + 1}, ${fObj.questionEnglish}`
            : `Extra guest ${extraGuestIndex + 1} ${fObj.questionHindi}`;
      }
    }
    if (reply) {
      speakAndListen(reply);
    }
    return;
  }

  if (checkinStep === "waiting_non_mandatory_confirmation") {
    askNonMandatoryConfirmation();
    return;
  }

  const currentDtField = dateTimeSteps.find(
    (item) => item.step === checkinStep
  );
  if (currentDtField) {
    const reply =
      speechLanguage === "en-IN"
        ? currentDtField.questionEnglish
        : currentDtField.questionHindi;
    speakAndListen(reply);
  }
}, [retryTrigger, modalOpened, advanceModalOpened, checkinStep, speechLanguage, dispatch]);

if (modalOpened || advanceModalOpened) {
  return null;
}

  const allVoiceCommands = [
    {
      screen: null,
      hi: "Booking karna",
      en: "Booking",
    },
    {
      screen: null,
      hi: "Advance booking karna",
      en: "Advance booking",
    },
    {
      screen: null,
      hi: "Maintenance",
      en: "Maintenance",
    },
    {
      screen: "ROOM_PREVIEW",
      hi: "Room dashboard kholo",
      en: "Open rooms",
    },
    {
      screen: "SETTINGS",
      hi: "Settings kholo",
      en: "Open settings",
    },
    {
      screen: "PERFORMANCE_GRAPH",
      hi: "Performance graph kholo",
      en: "Open performance graph",
    },
    {
      screen: "REPORTS",
      hi: "Reports kholo",
      en: "Open reports",
    },
    {
      screen: "PROFILE",
      hi: "Profile kholo",
      en: "Open profile",
    },
    {
      screen: "HOTEL_GALLERY",
      hi: "Hotel gallery kholo",
      en: "Open hotel gallery",
    },
    {
      screen: "NOTIFICATION",
      hi: "Notification kholo",
      en: "Open notification",
    },
    {
      screen: "DEPARTURE_LIST",
      hi: "Departure list kholo",
      en: "Open departure list",
    },
    {
      screen: "TODAYS_ARRIVALS",
      hi: "Today arrival kholo",
      en: "Open arrivals",
    },
    {
      screen: "DOCUMENT_SCANNER",
      hi: "Document scanner kholo",
      en: "Open document scanner",
    },
    {
      screen: "PREMIUM",
      hi: "Premium kholo",
      en: "Open premium",
    },
  ];

  const visibleVoiceCommands = allVoiceCommands.filter(
    (item) =>
      item.screen === null ||
      availableScreens.length === 0 ||
      availableScreens.includes(item.screen)
  );

  return (
    <View
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: "rgba(0,0,0,0.88)",
        zIndex: 99999,
        elevation: 20,
      }}
    >

      {/* Close Button */}

      <Pressable
        onPress={closeAssistant}
        style={{
          position: "absolute",
          top: isCompactHeight ? 32 : 45,
          right: 20,
          width: 42,
          height: 42,
          borderRadius: 21,
          backgroundColor: "#FFFFFF",
          justifyContent: "center",
          alignItems: "center",
          elevation: 8,
          zIndex: 10,
        }}
      >
        <Text
          style={{
            fontSize: 28,
            color: "#333333",
            lineHeight: 32,
          }}
        >
          ×
        </Text>
      </Pressable>

      <ScrollView
        style={{ flex: 1, width: "100%" }}
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: "center",
          alignItems: "center",
          paddingTop: isCompactHeight ? 72 : 84,
          paddingBottom: 24,
          paddingHorizontal: 16,
        }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >

      {/* Assistant Title */}

      <Text
        style={{
          fontSize: isCompactWidth ? 20 : 23,
          color: "#FFFFFF",
          fontWeight: "700",
          marginBottom: isCompactHeight ? 18 : 28,
          textAlign: "center",
        }}
      >
        HotelOptix AI Assistant
      </Text>

      {/* Language Toggle */}
      <View
        style={{
          flexDirection: "row",
          marginBottom: isCompactHeight ? 18 : 24,
          gap: 12,
          flexWrap: "wrap",
          justifyContent: "center",
        }}
      >
        <Pressable
          onPress={() => {
            setSpeechLanguage("hi-IN");
            setAssistantReply("Namaste! Aap kya karna chahte hain?");
          }}
          style={{
            paddingVertical: isCompactHeight ? 8 : 10,
            paddingHorizontal: 18,
            borderRadius: 20,
            backgroundColor:
              speechLanguage === "hi-IN" ? "#6A64F8" : "#25233D",
          }}
        >
          <Text style={{ color: "#FFFFFF" }}>
            हिंदी / Hinglish
          </Text>
        </Pressable>

        <Pressable
          onPress={() => {
            setSpeechLanguage("en-IN");
            setAssistantReply("Hello! What would you like me to do?");
          }}
          style={{
            paddingVertical: isCompactHeight ? 8 : 10,
            paddingHorizontal: 18,
            borderRadius: 20,
            backgroundColor:
              speechLanguage === "en-IN" ? "#6A64F8" : "#25233D",
          }}
        >
          <Text style={{ color: "#FFFFFF" }}>
            English
          </Text>
        </Pressable>
      </View>

      {/* Microphone Circle */}
      <View
        style={{
          width: micOuterSize,
          height: micOuterSize,
          borderRadius: micOuterSize / 2,
          backgroundColor: "#6A64F8",
          justifyContent: "center",
          alignItems: "center",
          elevation: 15,
        }}
      >
        <Pressable
          disabled={processing}
          onPress={
            recognizing
              ? () => ExpoSpeechRecognitionModule.stop()
              : startListening
          }
          style={{
            width: micInnerSize,
            height: micInnerSize,
            borderRadius: micInnerSize / 2,
            backgroundColor: recognizing
              ? "#E53935"
              : "#5149D9",
            justifyContent: "center",
            alignItems: "center",
            opacity: processing ? 0.6 : 1,
          }}
        >
          <Text
            style={{
              fontSize: Math.round(micInnerSize * 0.35),
              color: "#FFFFFF",
            }}
          >
            {recognizing ? "■" : "🎙️"}
          </Text>
        </Pressable>
      </View>

      {/* Listening Status */}

      <Text
        style={{
          marginTop: isCompactHeight ? 16 : 22,
          fontSize: isCompactWidth ? 14 : 16,
          color: "#FFFFFF",
          fontWeight: "700",
          textAlign: "center",
        }}
      >
        {processing
          ? "AI is thinking..."
          : recognizing
          ? "Listening..."
          : "Tap microphone and speak"}
      </Text>

      {/* User Command */}

      {transcript ? (
        <View
          style={{
            marginTop: 18,
            padding: 14,
            backgroundColor: "#25233D",
            borderRadius: 12,
            width: "92%",
            maxWidth: 460,
          }}
        >
          <Text
            style={{
              color: "#B7B2FF",
              fontSize: 12,
              marginBottom: 5,
            }}
          >
            YOUR COMMAND
          </Text>

          <Text
            style={{
              color: "#FFFFFF",
              fontSize: isCompactWidth ? 14 : 15,
            }}
          >
            {transcript}
          </Text>
        </View>
      ) : null}

      {/* AI Reply */}

      <View
        style={{
          marginTop: 14,
          padding: 14,
          backgroundColor: "#25233D",
          borderRadius: 12,
          width: "92%",
          maxWidth: 460,
        }}
      >
        <Text
          style={{
            color: "#B7B2FF",
            fontSize: 12,
            marginBottom: 5,
          }}
        >
          HOTEL OPTIX
        </Text>

        <Text
          style={{
            color: "#FFFFFF",
            fontSize: isCompactWidth ? 14 : 15,
          }}
        >
          {assistantReply}
        </Text>
      </View>

      {/* Available Voice Commands */}

      <View
        style={{
          marginTop: 14,
          padding: 14,
          backgroundColor: "#25233D",
          borderRadius: 12,
          width: "92%",
          maxWidth: 460,
        }}
      >
        <Text
          style={{
            color: "#B7B2FF",
            fontSize: 12,
            marginBottom: 10,
          }}
        >
          {speechLanguage === "en-IN" ? "VOICE COMMANDS" : "COMMANDS"}
        </Text>

        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            gap: 8,
          }}
        >
          {visibleVoiceCommands.map((cmd, idx) => (
            <View
              key={`${cmd.hi}-${idx}`}
              style={{
                backgroundColor: "#1B1930",
                borderWidth: 1,
                borderColor: "#3D3866",
                borderRadius: 16,
                paddingVertical: 6,
                paddingHorizontal: 11,
              }}
            >
              <Text
                style={{
                  color: "#FFFFFF",
                  fontSize: isCompactWidth ? 12 : 13,
                }}
              >
                {speechLanguage === "en-IN" ? cmd.en : cmd.hi}
              </Text>
            </View>
          ))}
        </View>
      </View>

      </ScrollView>

    </View>
  );
};

export default VoiceAssistantScreen;
