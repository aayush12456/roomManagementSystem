import React, { useEffect, useState, useRef} from 'react';
import { NavigationContainer,  createNavigationContainerRef } from '@react-navigation/native';
import { PaperProvider } from 'react-native-paper';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Provider } from 'react-redux';
import * as SecureStore from 'expo-secure-store';
import io from 'socket.io-client';
import axios from "axios";
import { DevSettings } from "react-native";
import * as Updates from "expo-updates";
import { AlertNotificationRoot } from 'react-native-alert-notification';
import store from './src/Redux/Store/store';
import SignUpPage from './src/Pages/signUpPage/signUpPage';
import LoginPage from './src/Pages/loginPage/loginPage';
import GetOtpPage from './src/Pages/getOtpPage/getOtpPage';
import DashboardPage from './src/Pages/dashboardPage/dashboardPage';
import HeaderPage from './src/Pages/headerPage/headerPage';
import EditProfilePage from './src/Pages/editProfilePage/editProfilePage';
import ProfileDetailsPage from './src/Pages/profileDetailsPage/profileDetailsPage';
import EditStaffProfilePage from './src/Pages/editStaffProfilePage/editStaffProfilePage';
import ProfilePage from './src/Pages/profilePage/profilePage';
import { LogBox } from 'react-native';
import ExistingAccountPage from './src/Pages/existingAccountPage/exisingAccountPage';
import { BackHandler } from "react-native";
import MaintenancePage from './src/Pages/maintenancePage/maintenancePage';
import * as Notifications from "expo-notifications";
// import * as Updates from "expo-updates";
// import { DevSettings } from "react-native";
import PaymentSuccessPage from './src/Pages/paymentSuccessPage/paymentSuccessPage';
import PaymentHistoryPage from './src/Pages/paymentHistoryPage/paymentHistoryPage';
import PrivacyPolicyPage from './src/Pages/privacyPolicyPage/privacyPolicyPage';
import InternetChecker from './src/components/common/internetChecker/internetChecker';
import SessionExpiredModal from './src/components/common/refresh/refreshAccessToken';
import SplashScreen from './src/components/splashScreen/splashScreen';
import AppExplainPage from './src/Pages/appExplainPage/appExplainPage';
import AllHotelPage from './src/Pages/allHotelPage/allHotelPage';
import AllHotelDetailsPage from './src/Pages/allHotelDetailsPage/allHotelDetailsPage';
import ContactUsPage from './src/Pages/contactUsPage/contactUsPage';
import ReplyPage from './src/Pages/replyPage/replyPage';
import AccessPage from './src/Pages/accessPage/accessPage';
import WelcomePage from './src/Pages/welcomePage/welcomePage';
import RoomBookingPage from './src/Pages/roomBookingPage/roomBookingPage';
import MultiHotelPage from './src/Pages/multiHotelPage/multiHotelPage';
import SmartFeaturesPage from './src/Pages/smartFeaturesPage/smartFeaturesPage';
import DocumentScannerPage from './src/Pages/documentScannerPage/docimentScannerPage';
import PreviewDocumentScreenPage from './src/Pages/previewDocumentScreenPage/previewDocumentScreenPage';
import CollagePage from './src/Pages/collagepPage/collagePage';
import { BASE_URL } from "./src/Redux/axios/config";
import GeminiTokenPage from './src/Pages/geminiTokenPage/geminiTokenPage';




LogBox.ignoreLogs([
  'Each child in a list should have a unique "key" prop.%s%s See https://react.dev/link/warning-keys for more information.',
  // "HwBackHandler.removeEventListener"
  "HwBackHandler.removeEventListener is not a function",
]);
if (!BackHandler.removeEventListener) {
  BackHandler.removeEventListener = () => {};
}
const Stack = createNativeStackNavigator();
const navigationRef = createNavigationContainerRef();



const findStaffByPhone = (obj, phone) => {
  if (!obj || !phone) return null;

  if (Array.isArray(obj)) {
    for (const item of obj) {
      const result = findStaffByPhone(item, phone);
      if (result) return result;
    }
    return null;
  }

  if (typeof obj === "object") {

    if (String(obj.phone) === String(phone)) {
      return obj;
    }

    for (const key of Object.keys(obj)) {
      const result = findStaffByPhone(obj[key], phone);

      if (result) return result;
    }
  }

  return null;
};

export default function App() {
  const [loginObj, setLoginObj] = useState(null);
  const [loading, setLoading] = useState(true);
  const socketRef = useRef(null);
  const [flag, setFlag] = useState(null);
  const pendingNotificationRef = useRef(null);
  const handledNotificationRef = useRef(new Set());

  // ✅ SecureStore se login data lana
  useEffect(() => {
    const getLoginDataToSecureStore = async () => {
      try {
        const data = await SecureStore.getItemAsync('loginOtpObj');
        if (data) {
          const parsedData = JSON.parse(data);
          setLoginObj(parsedData);
          // console.log('Retrieved login obj Data:', parsedData);
        } else {
          // console.log('No login obj data found in SecureStore');
          setLoginObj({});
        }
        const storedFlag = await SecureStore.getItemAsync('flag');

        if (storedFlag) {
          setFlag(storedFlag);
        } else {
          setFlag(null);
        }
      } catch (error) {
        console.error('Error retrieving SecureStore data:', error);
        setLoginObj({});
      }
      finally {
        setTimeout(() => {
          setLoading(false);
        }, 2000);   // 👈 2 second splash force karega
      }
    };

    getLoginDataToSecureStore();
  }, []);
  
  const isLoggedIn = loginObj && loginObj.token && loginObj.token !== "";
  const hotelId = loginObj?.matchedHotels?.[0]?._id;

  const handleNotificationResponse = async (response, isInitial = false) => {

    if (!response) return;
  
    const requestId =
      response.notification?.request?.identifier;
  
    // Duplicate notification handling prevent
    if (
      requestId &&
      handledNotificationRef.current.has(requestId)
    ) {
      return;
    }
  
    // Navigation ready nahi hai to pending rakho
    if (!navigationRef.isReady()) {
      pendingNotificationRef.current = { response, isInitial };
      return;
    }
  
    if (requestId) {
      handledNotificationRef.current.add(requestId);
    }

    if (isInitial && requestId) {
      try {
        const lastColdId = await SecureStore.getItemAsync(
          "lastHandledColdNotificationId"
        );
        if (lastColdId === requestId) {
          return;
        }
        await SecureStore.setItemAsync(
          "lastHandledColdNotificationId",
          requestId
        );
      } catch (error) {
        console.log("Cold notification storage error:", error);
      }
    }
  
    const data =
      response.notification.request.content.data;


      // Room/Floor notifications par app reload (only when app was already running, not on cold start)
const reloadTypes = [
  "ROOM_ADDED",
  "FLOOR_ADDED",
  "ROOM_DELETE",
];

if (reloadTypes.includes(data?.type)) {
  try {
    // Last notification response clear karna,
    // taaki reload ke baad same notification dobara process na ho.
    await Notifications.clearLastNotificationResponseAsync();
  } catch (error) {
    console.log("Notification clear error:", error);
  }

  if (!isInitial) {
    if (__DEV__) {
      // Development build
      DevSettings.reload();
    } else {
      // Production build
      await Updates.reloadAsync();
    }

    return;
  }
}
  
    console.log("Notification clicked:", data);
  
    // PROFILE ADDED
    if (data?.type === "PROFILE_ADDED") {
  
      try {
  
        if (!data?.hotelId || !data?.staffPhone) {
          navigationRef.navigate("HeaderPage");
          return;
        }
  
        // Latest staff data fetch
        const response = await axios.get(
          `${BASE_URL}/hotel/getStaffPlusOwner/${data.hotelId}`
        );
  
        const latestStaff = findStaffByPhone(
          response?.data,
          data.staffPhone
        );
  
        if (!latestStaff) {
  
          // console.log("Notification staff not found");
  
          navigationRef.navigate("HeaderPage");
          return;
        }
  
        // Directly open staff details
        navigationRef.navigate("ProfileDetailsPage", {
          formData: latestStaff,
          heading: "Staff Details",
          hotelId: data.hotelId,
        });
  
      } catch (error) {
  
        console.log(
          "Notification navigation error:",
          error?.response?.data || error.message
        );
  
        navigationRef.navigate("HeaderPage");
      }
  
      return;
    }
  
    // Deleted profile or other existing notification types
    // if (
    //   data?.type === "PROFILE_DELETE" ||
    //   data?.type === "ROOM_ADDED" ||
    //   data?.type === "FLOOR_ADDED" ||
    //   data?.type === "ROOM_DELETE"
    // ) {
  
    //   navigationRef.navigate("HeaderPage");
  
    //   return;
    // }
  
    // // Unknown notification fallback
    // navigationRef.navigate("HeaderPage");
    if (data?.type === "PROFILE_DELETE") {
      navigationRef.navigate("HeaderPage", {
        screen: "Profile",
        params: {
          openTab: "allStaff",
          refreshToken: Date.now(),
        },
      });
      return;
    }
    
    // if (
    //   data?.type === "ROOM_ADDED" ||
    //   data?.type === "FLOOR_ADDED" ||
    //   data?.type === "ROOM_DELETE"
    // ) {
    //   navigationRef.navigate("HeaderPage");
    //   return;
    // }

    if (data?.type === "ROOM_ADDED") {
      navigationRef.navigate("HeaderPage", {
        screen: "Room Preview",
      });
      return;
    }
    
    if (
      data?.type === "FLOOR_ADDED" ||
      data?.type === "ROOM_DELETE"
    ) {
      navigationRef.navigate("HeaderPage");
      return;
    }
  };


  useEffect(() => {
    if (!hotelId) return;
    if (!socketRef.current) {
      socketRef.current = io(BASE_URL, {
        transports: ['websocket'],
        reconnection: true,
        reconnectionAttempts: 10,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 5000,
        timeout: 20000,
        pingTimeout: 60000,
        pingInterval: 25000,
      });

      socketRef.current.emit('setup', hotelId);

      socketRef.current.on('connect', () => {
        console.log('✅ Connected to server');
        console.log('🔑 Socket ID:', socketRef.current.id);
      });

      socketRef.current.on('disconnect', () => {
        console.log('⚠️ Disconnected from server');
      });

      socketRef.current.on('connected', () => {
        console.log('🔗 Socket is connected');
      });
    }

    return () => {
      if (socketRef.current) {
        socketRef.current.disconnect();
        console.log('🔌 Socket disconnected on cleanup');
      }
    };
  }, [hotelId]);

  // useEffect(() => {
  //   const subscription =
  //     Notifications.addNotificationResponseReceivedListener((response) => {
  //       const data = response.notification.request.content.data;
  //       // console.log("🔔 Notification clicked:", data);
  
  //       if (data?.type === "ROOM_ADDED"||data?.type === "FLOOR_ADDED" 
  //       ||data?.type === "ROOM_DELETE"||data?.type === "PROFILE_ADDED" || 
  //       data?.type === "PROFILE_DELETE") {
  //         // console.log("🔄 Reloading app on THIS device only");
  
  //         if (__DEV__) {
  //           DevSettings.reload();     // dev build
  //         } 
  //         else {
  //           Updates.reloadAsync();    // preview / production
  //         }
  //       }
  //     });
  
  //   return () => subscription.remove();
  // }, []);
  
  useEffect(() => {

    // Foreground / Background notification click
    const subscription =
      Notifications.addNotificationResponseReceivedListener(
        (response) => {
          handleNotificationResponse(response, false);
        }
      );
  
    // App completely closed thi aur notification click karke open hui
    Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (response) {
          handleNotificationResponse(response, true);
        }
      })
      .catch((error) => {
        console.log("Last notification error:", error);
      });
  
    return () => {
      subscription.remove();
    };
  
  }, []);

  return (

    <Provider store={store}>
         <PaperProvider>
      <AlertNotificationRoot theme='dark'>
      <NavigationContainer
       ref={navigationRef}
       onReady={() => {
     
         const pendingResponse =
           pendingNotificationRef.current;
     
         if (pendingResponse) {
     
           pendingNotificationRef.current = null;
     
           handleNotificationResponse(
             pendingResponse.response,
             pendingResponse.isInitial
           );
     
         }
     
       }}
      >
      <InternetChecker />
      <SessionExpiredModal
        navigationRef={navigationRef}
        onLogout={() => setLoginObj({})}
      />
        {loading ? (
          // ✅ Loader yaha render hoga
          // <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
          //   <ActivityIndicator size="large" color="orange" />
          // </View>
          <SplashScreen/>
        ) : (
          // ✅ Navigation tab render hoga
          <Stack.Navigator initialRouteName={isLoggedIn ? "HeaderPage" : flag=='1'?'LoginPage':'WelcomePage'}>
              <Stack.Screen
              name="WelcomePage"
              component={WelcomePage}
              options={{ headerShown: false }}
            />
                <Stack.Screen
              name="RoomBookingPage"
              component={RoomBookingPage}
              options={{ headerShown: false }}
            />
            <Stack.Screen
              name="MultiHotelPage"
              component={MultiHotelPage}
              options={{ headerShown: false }}
            />
             <Stack.Screen
              name="SmartFeaturesPage"
              component={SmartFeaturesPage}
              options={{ headerShown: false }}
            />
            <Stack.Screen
              name="DashboardPage"
              component={DashboardPage}
              options={{ headerShown: false }}
            />
            <Stack.Screen
              name="LoginPage"
              component={LoginPage}
              options={{ headerShown: false }}
            />
            <Stack.Screen
              name="SignUpPage"
              component={SignUpPage}
              options={{ headerShown: false }}
            />
            <Stack.Screen
              name="GetOtpPage"
              component={GetOtpPage}
              options={{ headerShown: false }}
            />
            <Stack.Screen
              name="HeaderPage"
              component={HeaderPage}
              options={{ headerShown: false }}
            />
               
               <Stack.Screen
              name="ProfilePage"
              component={ProfilePage}
              options={{ headerShown: false }}
            />
                 <Stack.Screen
              name="EditProfilePage"
              component={EditProfilePage}
              options={{ headerShown: false }}
            />
              <Stack.Screen
              name="ProfileDetailsPage"
              component={ProfileDetailsPage}
              options={{ headerShown: false }}
            />
             <Stack.Screen
              name="EditStaffProfilePage"
              component={EditStaffProfilePage}
              options={{ headerShown: false }}
            />
              <Stack.Screen
              name="ExistingAccountPage"
              component={ExistingAccountPage}
              options={{ headerShown: false }}
            />
             <Stack.Screen
              name="MaintenancePage"
              component={MaintenancePage}
              options={{ headerShown: false }}
            />
              <Stack.Screen
              name="PaymentSuccessPage"
              component={PaymentSuccessPage}
              options={{ headerShown: false }}
            />
            <Stack.Screen
              name="PaymentHistoryPage"
              component={PaymentHistoryPage}
              options={{ headerShown: false }}
            />
                 <Stack.Screen
              name="PrivacyPolicyPage"
              component={PrivacyPolicyPage}
              options={{ headerShown: false }}
            />
            <Stack.Screen
              name="AppExplainPage"
              component={AppExplainPage}
              options={{ headerShown: false }}
            />
             <Stack.Screen
              name="AllHotelPage"
              component={AllHotelPage}
              options={{ headerShown: false }}
            />
            <Stack.Screen
              name="AllHotelDetailsPage"
              component={AllHotelDetailsPage}
              options={{ headerShown: false }}
            />
               <Stack.Screen
              name="ContactUsPage"
              component={ContactUsPage}
              options={{ headerShown: false }}
            />
             <Stack.Screen
              name="ReplyPage"
              component={ReplyPage}
              options={{ headerShown: false }}
            />
              <Stack.Screen
              name="AccessPage"
              component={AccessPage}
              options={{ headerShown: false }}
            />

<Stack.Screen
              name="documentScanner"
              component={DocumentScannerPage}
              options={{ headerShown: false }}
            />
   <Stack.Screen
              name="PreviewDocumentScreen"
              component={PreviewDocumentScreenPage}
              options={{ headerShown: false }}
            />
              <Stack.Screen
              name="CollagePageScreen"
              component={CollagePage}
              options={{ headerShown: false }}
            />
             <Stack.Screen
              name="GeminiTokenScreen"
              component={GeminiTokenPage}
              options={{ headerShown: false }}
            />
          </Stack.Navigator>
        )}
      </NavigationContainer>
      </AlertNotificationRoot>
      </PaperProvider>
    </Provider>


  );
}