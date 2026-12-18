import { createDrawerNavigator,DrawerContentScrollView,DrawerItemList } from '@react-navigation/drawer';
import DashboardPage from '../../../Pages/dashboardPage/dashboardPage';
import ReportPage from '../../../Pages/reportPage/reportPage';
import { Image,View ,Text} from 'react-native';
import { Button } from 'react-native-paper';
import * as SecureStore from 'expo-secure-store';
import { useNavigation } from '@react-navigation/native';
import room from '../../../../assets/sidebarIcons/bed.png'
import chart from '../../../../assets/sidebarIcons/pieChart.png'
import report from '../../../../assets/sidebarIcons/report.png'
import setting from '../../../../assets/sidebarIcons/settingImg.png'
import myProfile from '../../../../assets/sidebarIcons/profile.png'
import hotelIcon from '../../../../assets/sidebarIcons/hotelIcon.png'
import premiumIcon from '../../../../assets/sidebarIcons/premium.png'
import departureIcon from '../../../../assets/sidebarIcons/departure.png'
import arrivalIcon from '../../../../assets/sidebarIcons/arrival.png'
import notifyIcon from '../../../../assets/notification.png'
import scanIcon from '../../../../assets/sidebarIcons/scan.png'
import ProfilePage from '../../../Pages/profilePage/profilePage';
import SettingsPage from '../../../Pages/settingsPage/settingsPage';
import PerformancePage from '../../../Pages/performancePage/performancePage';
import HotelGalleryPage from '../../../Pages/hotelGalleryPage/hotelGalleryPage';
import NotificationPage from '../../../Pages/notificationPage/notificationPage';
import io from "socket.io-client";
import axios from "axios";
import PaymentPage from '../../../Pages/paymentPage/paymentPage';
import TrialCountDown from '../../trialCountDown/trialCountDown';
import { useSelector } from 'react-redux';
import { useState,useRef } from 'react';
import PlanScreen from '../planScreen/planScreen';
import DeparturePage from '../../../Pages/departurePage/departurePage';
import ArrivalPage from '../../../Pages/arrivalPage/arrivalPage';
import DocumentScannerPage from '../../../Pages/documentScannerPage/docimentScannerPage';
import { BASE_URL } from "../../../Redux/axios/config";
import VoiceAssistant from '../../voiceAssistant/voiceAssistant';
import VoiceAssistantScreen from '../../voiceAssistantScreen/voiceAssistantScreen';


const socket = io.connect(BASE_URL)

const Header=({profile,allStaffPlusOwner,hotelId,profileArrays,policeReport,totalRoom,
  hotelImgFirst,hotelName,notifyTokenArray,notifyToken,setTimeEnd,planStatus,accessToken,refreshToken})=>{

    const Drawer = createDrawerNavigator();
    const drawerNavigationRef = useRef(null);
    const navigation = useNavigation();
    const planSlice=useSelector((state)=>state.planScreenData.planScreenToggle)
    const voiceAssistSelector=useSelector((state)=>state.voiceToggle.voiceToggle)
    // console.log('voice assist',voiceAssistSelector)
    // console.log('profile is',profile)
    const paymentActiveSelector=useSelector((state)=>state.getPaymentActive.getPaymentActiveObj)
    // console.log('pay seelctor',paymentActiveSelector)
    // console.log('hotelid',hotelId)
    // console.log('notify tokens',notifyToken)
    // console.log('polive',policeReport)
    const policeReportArray=policeReport
    const [isLast24Hours, setIsLast24Hours] = useState(false);
    
    const removeLoginData = async () => {
        try {
          await SecureStore.deleteItemAsync('loginOtpObj');
          // console.log('login obj removed from SecureStore');
        } catch (error) {
          console.error('Error removing login obj:', error);
        }
      };
    const logoutHandler=async()=>{
      try {
        const response = await axios?.post(`${BASE_URL}/hotel/deleteNotificationToken/${hotelId}`,{notifyToken:notifyToken});
        // console.log('notify token delete',response?.data)
        socket.emit('deleteNotificationToken', response?.data)
    } catch (error) {
        // console.error('Error sending activate', error);
    }
     removeLoginData()
     navigation.navigate('LoginPage')
    }
    // console.log('is last',isLast24Hours)

  

    const availableVoiceScreens = [
      "ROOM_PREVIEW",
      "PERFORMANCE_GRAPH",
      "PROFILE",
      "SETTINGS",
      "NOTIFICATION",
    
      ...(profile?.post === "Housekeeping Staff"
        ? []
        : [
            "REPORTS",
            "DEPARTURE_LIST",
            "TODAYS_ARRIVALS",
            "DOCUMENT_SCANNER",
          ]),
    
      ...(!profile?.post
        ? ["HOTEL_GALLERY"]
        : []),
    
      ...(
        !profile?.post &&
        planStatus !== "free" &&
        paymentActiveSelector?.activeSubscription == null
          ? ["PREMIUM"]
          : []
      ),
    ];
return (
    <>
    {voiceAssistSelector===false?<VoiceAssistant />:null}
  {planSlice===false ? <Drawer.Navigator
   screenListeners={({ navigation: drawerNavigation }) => {
    drawerNavigationRef.current = drawerNavigation;
    return {};
  }}
  drawerContent={(props) => (
    <DrawerContentScrollView {...props} 
  
contentContainerStyle={{ flexGrow: 1 }}
showsVerticalScrollIndicator={true}
    >
      <TrialCountDown hotelId={hotelId}   onLast24HoursChange={setIsLast24Hours} setTimeEnd={setTimeEnd}/>
      {/* 👇 Profile Section Top Fixed */}
      <View style={{ alignItems: "center", paddingVertical: 20 }}>
        <Image
          source={{ uri: profile?.image }}
          style={{
            width: 100,
            height: 100,
            borderRadius: 60,
            marginBottom: 5,
          }}
        />
        <Text style={{ color: "black", fontSize: 20,fontWeight:500,textAlign:'center',paddingTop:6 }}>{profile?.name}</Text>
        <Text style={{ color: "#666666",textAlign:'center',paddingTop:6 }}>{hotelName}</Text>
      </View>

      <View style={{ marginTop: 20 }}>
        <DrawerItemList {...props} />
      </View>

      {/* 👇 Logout Button Bottom Fixed */}
      <View style={{ padding: 20, marginTop: "auto" }}>
  <Button
    mode="contained"
    buttonColor="#F3F4F6"
    textColor="#374151"
    style={{
      borderRadius: 25,
      height: 50,
      justifyContent: "center",
      elevation: 0, // shadow remove for clean look
      borderWidth:1,
      borderColor:'#E5E7EB'
    }}
    contentStyle={{
      height: 50,
    }}
    onPress={logoutHandler}
  >
    Sign Out
  </Button>
</View>
    </DrawerContentScrollView>
  )}
>
     {/* <Drawer.Screen
        name='Room Preview'
        component={DashboardPage}
        options={{
          drawerIcon:()=>(
            <Image  source={room}
            style={{ width: 20, height: 20 }}/>
        ),
        }}
        
      /> */}
    
        <Drawer.Screen
        name='Room Preview'
        options={{
          drawerIcon:()=>(
            <Image  source={room}
            style={{ width: 20, height: 20 }}/>
        ),
        }}
        
      >
           {(props) => <DashboardPage {...props} profile={profile} notifyTokenArray={notifyTokenArray}
           planStatus={planStatus} hotelName={hotelName}
           />}
        </Drawer.Screen>

         <Drawer.Screen
        name='Performance Graph'
        options={{
          drawerIcon:()=>(
            <Image  source={chart}
            style={{ width: 20, height: 20 }}/>
        ),
        }}
      >
            {(props) => <PerformancePage {...props} policeReport={policeReportArray} totalRoom={totalRoom}/>}
        </Drawer.Screen>

         {profile?.post === "Housekeeping Staff"?null:<Drawer.Screen
        name='Reports'
        options={{
          drawerIcon:()=>(
            <Image  source={report}
            style={{ width: 20, height: 20 }}/>
        ),
        }}
      >
         {(props) => <ReportPage {...props}  planStatus={planStatus}/>}
        </Drawer.Screen>}

      <Drawer.Screen
        name='Profile'
        options={{
          drawerIcon:()=>(
            <Image  source={myProfile}
            style={{ width: 20, height: 20 }}/>
        ),
        }}
      >
        {(props) => <ProfilePage {...props}  profile={profile} allStaffOwner={allStaffPlusOwner}
         hotelIds={hotelId} notifyTokenArray={notifyTokenArray} planStatus={planStatus} hotelName={hotelName}
         accessToken={accessToken} refreshToken={refreshToken}
         />}
        </Drawer.Screen>

        <Drawer.Screen
        name='Settings'
        options={{
          drawerIcon:()=>(
            <Image  source={setting}
            style={{ width: 20, height: 20 }}/>
        ),
        }}
      >
      {(props) => <SettingsPage {...props}  profileArray={profileArrays} hotelId={hotelId}  
       phone={profile?.phone}  hotelImgFirst={hotelImgFirst} hotelName={hotelName} profile={profile}/>}
        </Drawer.Screen>

        {!profile?.post?<Drawer.Screen
        name='Hotel Gallery'
        options={{
          drawerIcon:()=>(
            <Image  source={hotelIcon}
            style={{ width: 20, height: 20 }}/>
        ),
        }}
      >
      {(props) => <HotelGalleryPage hotelImg={hotelImgFirst} hotelId={hotelId}  />}
        </Drawer.Screen>:null}

 <Drawer.Screen
        name='Notification'
        options={{
          drawerIcon:()=>(
            <Image  source={notifyIcon}
            style={{ width: 20, height: 20 }}/>
        ),
        }}
      >
      {(props) =><NotificationPage hotelId={hotelId}  allStaffOwner={allStaffPlusOwner} />}
        </Drawer.Screen>

        {profile?.post === "Housekeeping Staff"?null: <Drawer.Screen
        name='Departure List'
        options={{
          drawerIcon:()=>(
            <Image  source={departureIcon}
            style={{ width: 20, height: 20 }}/>
        ),
        }}
      >
      {(props) =><DeparturePage hotelId={hotelId} />}
        </Drawer.Screen>}

        {profile?.post === "Housekeeping Staff"?null: <Drawer.Screen
        name="Today’s Arrivals"
        options={{
          drawerIcon:()=>(
            <Image  source={arrivalIcon}
            style={{ width: 20, height: 20 }}/>
        ),
        }}
      >
      {(props) =><ArrivalPage hotelId={hotelId} />}
        </Drawer.Screen>}


        {profile?.post === "Housekeeping Staff"?null: <Drawer.Screen
        name="Document scanner"
        options={{
          drawerIcon:()=>(
            <Image  source={scanIcon}
            style={{ width: 20, height: 20 }}/>
        ),
        }}
      >
      {(props) =><DocumentScannerPage  planStatus={planStatus} paymentActiveSelector={paymentActiveSelector}/>}
        </Drawer.Screen>}

       { !profile?.post && planStatus !== "free" && paymentActiveSelector.activeSubscription==null?<Drawer.Screen
        name='Premium'
        options={{
          drawerIcon:()=>(
            <Image  source={premiumIcon}
            style={{ width: 20, height: 20 }}/>
        ),
        }}
      >
      {(props) =><PaymentPage hotelId={hotelId} profile={profile}   />}
        </Drawer.Screen>:null}

      
     </Drawer.Navigator>
    :
    <PlanScreen hotelId={hotelId} profile={profile}/> 
    
    
    }
      {planSlice === false && voiceAssistSelector === true ? (
    <VoiceAssistantScreen
      navigation={drawerNavigationRef.current}
      availableScreens={availableVoiceScreens}
      profile={profile}
    />
  ) : null}
     
    </>
)
}
export default Header