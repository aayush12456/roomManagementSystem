
// import { GoogleGenAI } from "@google/genai";

// const API_KEY = process.env.EXPO_PUBLIC_GEMINI_API_KEY;
// const MODEL = "gemini-3.5-flash";

// let aiInstance = null;

// const getAI = () => {
//   if (!API_KEY) {
//     throw new Error("Gemini API key missing hai.");
//   }

//   if (!aiInstance) {
//     aiInstance = new GoogleGenAI({
//       apiKey: API_KEY,
//     });
//   }

//   return aiInstance;
// };
// const getReplyLanguage = (speechLanguage) => {
//   return speechLanguage === "en-IN"
//     ? "English"
//     : "Hindi or natural Hinglish";
// };

// export const processVoiceCommand = async (
//   userCommand,
//   availableScreens = [],
//   speechLanguage = "hi-IN"
// ) => {
//   try {
//     if (!userCommand || !userCommand.trim()) {
//       throw new Error("Voice command empty hai.");
//     }

//     const ai = getAI();

//     const replyLanguage = getReplyLanguage(speechLanguage);

//     const prompt = `
// You are HotelOptix AI Voice Assistant.

// Your job is to understand voice commands given by the user
// and navigate inside the HotelOptix hotel management application.

// USER COMMAND:
// "${userCommand}"

// AVAILABLE SCREEN KEYS:
// ${JSON.stringify(availableScreens)}

// SCREEN KEY MEANINGS:

// ROOM_PREVIEW:
// Room Preview, rooms, room list, kamre, kamra

// PERFORMANCE_GRAPH:
// Performance Graph, performance, graph, performance report

// REPORTS:
// Reports, report section, reports page

// PROFILE:
// Profile, my profile, personal profile

// SETTINGS:
// Settings, setting

// HOTEL_GALLERY:
// Hotel Gallery, gallery, hotel photos

// NOTIFICATION:
// Notification, notifications, alerts

// DEPARTURE_LIST:
// Departure List, departure, checkout list

// TODAYS_ARRIVALS:
// Today's Arrivals, arrivals, arrival list

// DOCUMENT_SCANNER:
// Document Scanner, scan document, scanner

// PREMIUM:
// Premium, premium plan, subscription

// IMPORTANT RULES:

// 1. Understand natural Hindi, English and Hinglish commands.

// 2. Identify what the user actually wants to open.
//    Do not simply guess a screen.

// 3. If the user asks to open a screen, return NAVIGATE.

// 4. The screen value must be an exact key from AVAILABLE SCREEN KEYS.

// 5. Never invent a screen key.

// 6. If the requested screen is not available in the list,
//    return UNKNOWN.

// 7. If the command is unclear or unrelated to navigation,
//    return UNKNOWN.

// 8. ALWAYS reply in ${replyLanguage}.

// 9. If English is selected, your reply must be completely in English.

// 10. If Hindi/Hinglish is selected, reply naturally in Hindi/Hinglish.

// 11. Keep replies short and conversational.

// 12. Return valid JSON only. Do not return markdown or explanations.

// CORRECT NAVIGATION EXAMPLE:

// {
//   "action": "NAVIGATE",
//   "screen": "PROFILE",
//   "reply": "Your profile is opening."
// }

// CORRECT HINDI NAVIGATION EXAMPLE:

// {
//   "action": "NAVIGATE",
//   "screen": "REPORTS",
//   "reply": "Reports open ho rahe hain."
// }

// UNKNOWN COMMAND EXAMPLE:

// {
//   "action": "UNKNOWN",
//   "screen": null,
//   "reply": "I could not understand your command."
// }

// Remember:
// The reply language must always follow the selected language.
// The screen key must always come from AVAILABLE SCREEN KEYS.
// `;

//     const response = await ai.models.generateContent({
//       model: MODEL,
//       contents: prompt,
//       config: {
//         responseMimeType: "application/json",
//         temperature: 0,
//       },
//     });

//     const result = response.text;

//     if (!result) {
//       throw new Error("Gemini ne empty response diya.");
//     }

//     // Parse Gemini JSON response
//     const jsonMatch = result.match(/\{[\s\S]*\}/);

//     if (!jsonMatch) {
//       throw new Error("Gemini response valid JSON nahi hai.");
//     }

//     const parsedResponse = JSON.parse(jsonMatch[0]);

//     // Validate action
//     if (
//       !["NAVIGATE", "UNKNOWN"].includes(parsedResponse.action)
//     ) {
//       throw new Error("Invalid Gemini action received.");
//     }

//     // Validate navigation screen
//     if (parsedResponse.action === "NAVIGATE") {
//       if (
//         !parsedResponse.screen ||
//         !availableScreens.includes(parsedResponse.screen)
//       ) {
//         return {
//           action: "UNKNOWN",
//           screen: null,
//           reply:
//             speechLanguage === "en-IN"
//               ? "This section is not available in your account."
//               : "Ye section aapke account mein available nahi hai.",
//         };
//       }
//     }

//     // Return final response
//     return {
//       action: parsedResponse.action,
//       screen:
//         parsedResponse.action === "NAVIGATE"
//           ? parsedResponse.screen
//           : null,
//       reply:
//         typeof parsedResponse.reply === "string" &&
//         parsedResponse.reply.trim()
//           ? parsedResponse.reply
//           : speechLanguage === "en-IN"
//           ? "I could not understand your command."
//           : "Mujhe aapki command samajh nahi aayi.",
//     };

//   } catch (error) {
//     console.log("Gemini API error:", error);
//     throw error;
//   }
// };



import { GoogleGenAI } from "@google/genai";
import axios from "axios";
import { BASE_URL } from "../../Redux/axios/config";

const MODEL = "gemini-3.5-flash";

let aiInstance = null;
let lastApiKey = null;

// Fetch Gemini API token from backend
const getAI = async () => {
  try {
    const response = await axios.get(
      `${BASE_URL}/hotel/getGeminiApi/1`
    );

    const API_KEY = response.data.geminiObj?.geminiKey;

    if (!API_KEY) {
      throw new Error("Gemini API key database mein nahi mili.");
    }

    // Token change hone par new instance create hoga
    if (!aiInstance || lastApiKey !== API_KEY) {
      aiInstance = new GoogleGenAI({
        apiKey: API_KEY,
      });

      lastApiKey = API_KEY;
    }

    return aiInstance;

  } catch (error) {
    console.log("Gemini Token Fetch Error:", error.message);
    throw error;
  }
};

const getReplyLanguage = (speechLanguage) => {
  return speechLanguage === "en-IN"
    ? "English"
    : "Hindi or natural Hinglish";
};

export const processVoiceCommand = async (
  userCommand,
  availableScreens = [],
  speechLanguage = "hi-IN"
) => {
  try {
    if (!userCommand || !userCommand.trim()) {
      throw new Error("Voice command empty hai.");
    }

    // Fetch latest Gemini token and get AI instance
    const ai = await getAI();

    const replyLanguage = getReplyLanguage(speechLanguage);

    const prompt = `
You are HotelOptix AI Voice Assistant.

Your job is to understand voice commands given by the user
and navigate inside the HotelOptix hotel management application.

USER COMMAND:
"${userCommand}"

AVAILABLE SCREEN KEYS:
${JSON.stringify(availableScreens)}

SCREEN KEY MEANINGS:

ROOM_PREVIEW:
Room Preview, rooms, room list, kamre, kamra

PERFORMANCE_GRAPH:
Performance Graph, performance, graph, performance report

REPORTS:
Reports, report section, reports page

PROFILE:
Profile, my profile, personal profile

SETTINGS:
Settings, setting

HOTEL_GALLERY:
Hotel Gallery, gallery, hotel photos

NOTIFICATION:
Notification, notifications, alerts

DEPARTURE_LIST:
Departure List, departure, checkout list

TODAYS_ARRIVALS:
Today's Arrivals, arrivals, arrival list

DOCUMENT_SCANNER:
Document Scanner, scan document, scanner

PREMIUM:
Premium, premium plan, subscription

IMPORTANT RULES:

1. Understand natural Hindi, English and Hinglish commands.

2. Identify what the user actually wants to open.
   Do not simply guess a screen.

3. If the user asks to open a screen, return NAVIGATE.

4. The screen value must be an exact key from AVAILABLE SCREEN KEYS.

5. Never invent a screen key.

6. If the requested screen is not available in the list,
   return UNKNOWN.

7. If the command is unclear or unrelated to navigation,
   return UNKNOWN.

8. ALWAYS reply in ${replyLanguage}.

9. If English is selected, your reply must be completely in English.

10. If Hindi/Hinglish is selected, reply naturally in Hindi/Hinglish.

11. Keep replies short and conversational.

12. Return valid JSON only. Do not return markdown or explanations.

CORRECT NAVIGATION EXAMPLE:

{
  "action": "NAVIGATE",
  "screen": "PROFILE",
  "reply": "Your profile is opening."
}

CORRECT HINDI NAVIGATION EXAMPLE:

{
  "action": "NAVIGATE",
  "screen": "REPORTS",
  "reply": "Reports open ho rahe hain."
}

UNKNOWN COMMAND EXAMPLE:

{
  "action": "UNKNOWN",
  "screen": null,
  "reply": "I could not understand your command."
}

Remember:
The reply language must always follow the selected language.
The screen key must always come from AVAILABLE SCREEN KEYS.
`;

    const response = await ai.models.generateContent({
      model: MODEL,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        temperature: 0,
      },
    });

    const result = response.text;

    if (!result) {
      throw new Error("Gemini ne empty response diya.");
    }

    // Parse Gemini JSON response
    const jsonMatch = result.match(/\{[\s\S]*\}/);

    if (!jsonMatch) {
      throw new Error("Gemini response valid JSON nahi hai.");
    }

    const parsedResponse = JSON.parse(jsonMatch[0]);

    // Validate action
    if (
      !["NAVIGATE", "UNKNOWN"].includes(parsedResponse.action)
    ) {
      throw new Error("Invalid Gemini action received.");
    }

    // Validate navigation screen
    if (parsedResponse.action === "NAVIGATE") {
      if (
        !parsedResponse.screen ||
        !availableScreens.includes(parsedResponse.screen)
      ) {
        return {
          action: "UNKNOWN",
          screen: null,
          reply:
            speechLanguage === "en-IN"
              ? "This section is not available in your account."
              : "Ye section aapke account mein available nahi hai.",
        };
      }
    }

    // Return final response
    return {
      action: parsedResponse.action,
      screen:
        parsedResponse.action === "NAVIGATE"
          ? parsedResponse.screen
          : null,
      reply:
        typeof parsedResponse.reply === "string" &&
        parsedResponse.reply.trim()
          ? parsedResponse.reply
          : speechLanguage === "en-IN"
          ? "I could not understand your command."
          : "Mujhe aapki command samajh nahi aayi.",
    };

  } catch (error) {
    console.log("Gemini API error:", error);
    throw error;
  }
};
