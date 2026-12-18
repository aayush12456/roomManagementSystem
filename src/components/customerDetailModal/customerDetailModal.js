import DateTimePicker from "@react-native-community/datetimepicker";
import { useState,useRef ,useEffect } from "react";
import { Text,TextInput,Button,Portal } from "react-native-paper"
import { Formik } from 'formik';
import { Dropdown } from 'react-native-paper-dropdown';
import { ALERT_TYPE, Toast } from 'react-native-alert-notification';
import accessImg from '../../../assets/roomIcon/noDelete.png'
import { customerDetailsSchema } from "../../schemas";
import { View,Pressable,Modal,Dimensions, ScrollView,Image,ActivityIndicator,Keyboard } from "react-native";
import SignatureScreen from "react-native-signature-canvas";
import {useSelector,useDispatch} from 'react-redux'
import io from "socket.io-client";
import axios from "axios";
import { passDataObjSliceAcions } from "../../Redux/Slice/passDataSliceObj/passDataSliceObj";
import { planScreenActions } from "../../Redux/Slice/planScreenSlice/planScreenSlice";
import { documentList } from "../../utils/signUpData";
import { BASE_URL } from "../../Redux/axios/config";
import { voiceCheckinActions } from "../../Redux/Slice/voiceCheckinSlice/voiceCheckinSlice";
import { voiceToggleActions } from "../../Redux/Slice/voiceToggleSlice/voiceToggleSlice";
import * as Speech from "expo-speech";
import { apiRequest } from "../common/refresh/refreshAccessToken";

const socket = io.connect(BASE_URL)

const safeTimeToISOString = (timeStr) => {
  // ✅ FULL SAFETY
  if (!timeStr || typeof timeStr !== "string") return "";

  try {
    let hours = 0;
    let minutes = 0;

    const lower = timeStr.toLowerCase();

    if (lower.includes("am") || lower.includes("pm")) {
      const parts = timeStr.split(" ");
      if (!parts[0]) return "";

      const timePart = parts[0].split(":");
      if (timePart.length !== 2) return "";

      hours = parseInt(timePart[0], 10);
      minutes = parseInt(timePart[1], 10);

      if (lower.includes("pm") && hours < 12) hours += 12;
      if (lower.includes("am") && hours === 12) hours = 0;
    } 
    else if (timeStr.includes(":")) {
      const timePart = timeStr.split(":");
      if (timePart.length !== 2) return "";

      hours = parseInt(timePart[0], 10);
      minutes = parseInt(timePart[1], 10);
    } 
    else {
      return "";
    }

    const date = new Date(1970, 0, 1, hours, minutes, 0);

    if (isNaN(date.getTime())) return "";

    return date.toISOString();
  } catch (error) {
    // console.log("safeTimeToISOString error:", error);
    return "";
  }
};


const CustomerDetailModal=({showAlert,setShowAlert,selectedRoomId,customerArray,roomType,floor,roomNo,
  currentDates,planStatus,paymentActiveSelector,profile})=>{
  // console.log('customer array',customerArray)
  // console.log('profile is customer',profile)
  // console.log('plan stat',planStatus)
 
  const hotelDetailSelector=useSelector((state)=>state.getHotelDetails.getHotelDetailsObj.hotelObj)
  const passDataSelector=useSelector((state)=>state.passDataObj.passDataObj)
  const recentBookObj=passDataSelector.obj
  const dispatch=useDispatch()
  // console.log('pass data obj ',passDataSelector)
  // console.log('hotel detail obj',hotelDetailSelector)
  // console.log('recent books',recentBookObj)
  const voiceFieldAnswer = useSelector(
  (state) => state.voiceCheckin.fieldAnswer
);
const voiceAssistantUI = useSelector(
  (state) => state.voiceCheckin
);
const activeVoiceField = useSelector(
  (state) => state.voiceCheckin.activeField
);
    const screenWidth = Dimensions.get("window").width;
    const [showDatePicker, setShowDatePicker] = useState(false);
    const [showTimePicker, setShowTimePicker] = useState(false);
    const [showDatesPicker, setShowDatesPicker] = useState(false);
    const [showTimesPicker, setShowTimesPicker] = useState(false);
    const [filterCustomerObj,setFilterCustomerObj]=useState({})
    const [matchRoomResponse,setMatchRoomResponse]=useState(false)
    const [dateResponse,setDateResponse]=useState(false)
    const [showTextField,setShowTextField]=useState(false)
    const [scrollEnabled, setScrollEnabled] = useState(true);
    const [showSignaturePad, setShowSignaturePad] = useState(false);
    const [signaturePadKey, setSignaturePadKey] = useState(0);
    const [loading, setLoading] = useState(false);

    const formikRef = useRef(null);
    const ref = useRef();
    const scrollViewRef = useRef(null);
    const fieldPositionsRef = useRef({});
    const extraGuestContainerYRef = useRef({});
    const extraFieldPositionsRef = useRef({});
    const guestCountTimerRef = useRef(null);
    const guestCountDispatchedRef = useRef(false);

    const lastTouchTimeRef = useRef(0);
    const handleFieldTouch = (field, index = null, extraData = null) => {
      if (!voiceAssistantUI?.modalOpened) return;
      const now = Date.now();
      if (now - lastTouchTimeRef.current < 800) return;
      lastTouchTimeRef.current = now;

      if (index !== null) {
        dispatch(
          voiceCheckinActions.focusField({
            field,
            index,
            guestType: "extra",
            idType: extraData,
          })
        );
      } else {
        dispatch(
          voiceCheckinActions.focusField({
            field,
            idType: extraData,
          })
        );
      }
    };
  
    useEffect(()=>{
    if(selectedRoomId){
    const matchRoom=customerArray.some((item)=>item.roomId==selectedRoomId)
    // console.log('match room',matchRoom)
     setMatchRoomResponse(matchRoom)
    }
    },[selectedRoomId,customerArray])
   
    useEffect(()=>{
      if(selectedRoomId && currentDates){
      const dateRoom=customerArray.some((item)=>item.currentDate==currentDates)
       setDateResponse(dateRoom)
      }
      },[selectedRoomId,customerArray,currentDates])
      
    useEffect(()=>{
      if(selectedRoomId){
      const customerObj=customerArray.find((item)=>item.roomId==selectedRoomId)
      // console.log('customer obj',customerObj)
      setFilterCustomerObj(customerObj)
      }
      },[selectedRoomId,customerArray])

      useEffect(() => {
        setShowSignaturePad(false);
        setScrollEnabled(true);
        setSignaturePadKey((prev) => prev + 1);
      }, [selectedRoomId, showAlert]);
  
    
    // console.log('filter customer obj',filterCustomerObj)
      const deleteCustomerDetails=async(customerId)=>{
        if (planStatus !== "free"&& paymentActiveSelector.activeSubscription==null) {
          dispatch(planScreenActions.planScreenVisibleToggle())
          return
        }
        if (loading) return; 
        setLoading(true); 

        const deleteObj={
        id:hotelDetailSelector?._id,
        customerId:customerId,
        }
        try {
          const response = await apiRequest({
            method: "POST",
            url: `${BASE_URL}/hotel/deleteCustomerDetails/${deleteObj.id}`,
            data: deleteObj,
          });
          
          if (!response) return;
          // console.log('response in delete obj is',response?.data)
          Toast.show({
            type: ALERT_TYPE.SUCCESS,
            title: "Guest checkout",
            textBody: `Room ${roomNo} available`,
            autoClose:10000,
            containerStyle: {
              borderRadius: 16,
              marginHorizontal: 20,
              paddingVertical: 12,
              backgroundColor: "#16A34A", // soft success green
            },
            titleStyle: {
              fontSize: 15,
              fontWeight: "600",
              color: "#fff",
            },
            textBodyStyle: {
              fontSize: 13,
              color: "#E5E7EB",
            },
          });
          
          socket.emit('deleteCustomerDetails', response?.data)
      } catch (error) {
          // console.error('Error sending activate', error);
      }
      finally {
        setLoading(false);   // ✅ STOP LOADER (always runs)
      }
      setShowAlert(false)
      }

      const updateCustomerDetailsData=()=>{
        setShowTextField(true)
      }    

 
    // console.log('filter customer',filterCustomerObj)

 
useEffect(() => {
  if (!voiceFieldAnswer || !formikRef.current) return;

  if (Array.isArray(voiceFieldAnswer)) {
    voiceFieldAnswer.forEach(({ field, value }) => {
      formikRef.current.setFieldValue(field, value);
      formikRef.current.setFieldTouched(field, true, false);
    });
    dispatch(voiceCheckinActions.clearFieldAnswer());
    return;
  }

  const { field, value } = voiceFieldAnswer;

  if (field === "totalCustomer") {
    const count = Math.max(1, parseInt(value, 10) || 1);

    const existing =
      formikRef.current.values.extraCustomers || [];

    const newArr = Array.from(
      { length: count - 1 },
      (_, index) => ({
        customerName: existing[index]?.customerName || "",
        customerAddress: existing[index]?.customerAddress || "",
        customerPhoneNumber:
          existing[index]?.customerPhoneNumber || "",
        customerIdProof: existing[index]?.customerIdProof || "",
        customerIdDetails:
          existing[index]?.customerIdDetails || "",
      })
    );

    formikRef.current.setFieldValue("totalCustomer", String(count));
    formikRef.current.setFieldValue("extraCustomers", newArr);

  } else if (field === "paymentPaid" || field === "totalPayment") {

    const currentValues = formikRef.current.values;

    const total = parseFloat(
      field === "totalPayment"
        ? value
        : currentValues.totalPayment || "0"
    ) || 0;

    const paid = parseFloat(
      field === "paymentPaid"
        ? value
        : currentValues.paymentPaid || "0"
    ) || 0;

    const due = Math.max(0, total - paid);

    formikRef.current.setFieldValue(field, value);
    formikRef.current.setFieldValue("paymentDue", String(due));
    formikRef.current.setFieldTouched(field, true, false);

  } else {
    formikRef.current.setFieldValue(field, value);
    formikRef.current.setFieldTouched(field, true, false);
  }

  dispatch(voiceCheckinActions.clearFieldAnswer());

}, [voiceFieldAnswer, dispatch]);

useEffect(() => {
  if (!activeVoiceField || !scrollViewRef.current) return;

  const scrollToActiveField = (attempt = 0) => {
    let targetY;

    if (
      activeVoiceField.guestType === "extra" &&
      activeVoiceField.index !== undefined
    ) {
      const groupY = extraGuestContainerYRef.current[activeVoiceField.index];
      const childY =
        extraFieldPositionsRef.current[
          `${activeVoiceField.index}_${activeVoiceField.field}`
        ];
      if (groupY !== undefined && childY !== undefined) {
        targetY = groupY + childY;
      } else if (groupY !== undefined) {
        targetY = groupY;
      }
    } else {
      targetY = fieldPositionsRef.current[activeVoiceField.field];
    }

    if (targetY !== undefined) {
      scrollViewRef.current?.scrollTo({
        y: Math.max(0, targetY - 12),
        animated: true,
      });
    } else if (attempt < 6) {
      setTimeout(() => scrollToActiveField(attempt + 1), 120);
    }
  };

  const timer = setTimeout(() => scrollToActiveField(0), 100);
  return () => clearTimeout(timer);
}, [activeVoiceField]);

return (
    <>
      <Formik 
      
      initialValues={{
 customerName: filterCustomerObj?.customerName || recentBookObj?.customerName|| '',
 customerAddress: filterCustomerObj?.customerAddress || recentBookObj?.customerAddress ||'',
 customerPhoneNumber: filterCustomerObj?.customerPhoneNumber || recentBookObj?.customerPhoneNumber|| '',
 customerEmail:filterCustomerObj?.customerEmail,
 totalCustomer: filterCustomerObj?.totalCustomer || '',
 relation:filterCustomerObj?.relation || '',
 customerIdProof: filterCustomerObj?.customerIdProof || '',
customerIdDetails: filterCustomerObj?.customerIdDetails || '',
 customerCity: filterCustomerObj?.customerCity || '',
 customerOccupation: filterCustomerObj?.customerOccupation || '',
 customerDestination: filterCustomerObj?.customerDestination || '',
 reasonToStay: filterCustomerObj?.reasonToStay || '',
 checkInDate: filterCustomerObj?.checkInDate || recentBookObj?.checkInDate|| '',
 checkOutDate: filterCustomerObj?.checkOutDate || '',
 checkOutTime: filterCustomerObj?.checkOutTime || '',
checkInTime: safeTimeToISOString(filterCustomerObj?.checkInTime),
personalCheckOutTime: safeTimeToISOString(
  filterCustomerObj?.personalCheckOutTime
),

 totalPayment: filterCustomerObj?.totalPayment || recentBookObj?.totalPayment||'',
 paymentPaid: filterCustomerObj?.paymentPaid || recentBookObj?.advancePayment|| '',
 paymentDue: filterCustomerObj?.paymentDue ||  (
  recentBookObj?.totalPayment && recentBookObj?.advancePayment
    ? String(
        Math.max(
          0,
          parseFloat(recentBookObj.totalPayment || "0") -
          parseFloat(recentBookObj.advancePayment || "0")
        )
      )
    : ""
)|| '',
executiveName: filterCustomerObj?.frontDeskExecutiveName || profile?.name || '',
 customerSignature: filterCustomerObj?.customerSignature || '',
extraCustomers: filterCustomerObj?.extraCustomers?.map(item => ({
  customerName: item.customerName || "",
  customerAddress: item.customerAddress || "",
  customerPhoneNumber: item.customerPhoneNumber || "",
  customerIdProof: item.customerIdProof || "",
  customerIdDetails: item.customerIdDetails || "",
})) || [],
      }}
      enableReinitialize 
      validationSchema={customerDetailsSchema}
      onSubmit={async(values,{ resetForm }) => {
        if (planStatus !== "free"&& paymentActiveSelector.activeSubscription==null) {
          dispatch(planScreenActions.planScreenVisibleToggle())
          return
        }
        if (loading) return; 
        setLoading(true); 
        const checkInTime = values.checkInTime
        ? new Date(values.checkInTime).toLocaleTimeString("en-IN", {
            hour: "2-digit",
            minute: "2-digit",
            hour12: true,
            timeZone: "Asia/Kolkata",
          })
        : "";

      const personalCheckOutTime = values.personalCheckOutTime
        ? new Date(values.personalCheckOutTime).toLocaleTimeString("en-IN", {
            hour: "2-digit",
            minute: "2-digit",
            hour12: true,
            timeZone: "Asia/Kolkata",
          })
        : "";
        const formattedExtraCustomers = values.extraCustomers.map((item, index) => ({
          extraCustomerLabel: `Extra Customer ${index + 1}`,   // ✅ YE TEXT JAAYEGA
          customerName: item.customerName,
          customerAddress: item.customerAddress,
          customerPhoneNumber: item.customerPhoneNumber,
          customerIdProof: item.customerIdProof,
          customerIdDetails: item.customerIdDetails
        }));
        

      const customerDetailsObj={
        id:hotelDetailSelector._id,
        roomId:selectedRoomId || recentBookObj?.roomId,
        currentDate:currentDates,
        roomType:roomType || recentBookObj?.roomType,
        floor:floor || recentBookObj?.floor,
        roomNo:roomNo || recentBookObj?.roomNo,
        customerName:values.customerName,
        customerAddress:values.customerAddress,
        customerPhoneNumber:values.customerPhoneNumber,
        customerEmail:values.customerEmail,
        totalCustomer:values.totalCustomer,
        extraCustomers:formattedExtraCustomers,
        relation: values.relation?.trim() || "NA",
        customerIdProof:values.customerIdProof,
        customerIdDetails:values.customerIdDetails,
        customerCity:values.customerCity,
        customerOccupation: values.customerOccupation?.trim() || "NA",
        customerDestination: values.customerDestination?.trim() || "NA",
        reasonToStay: values.reasonToStay?.trim() || "NA",
        checkInDate:values.checkInDate,
        checkInTime:checkInTime,
        checkOutDate:values.checkOutDate,
        personalCheckOutTime:personalCheckOutTime,
        checkOutTime:hotelDetailSelector?.checkOutTime,
        totalPayment:values.totalPayment,
        paymentPaid:values.paymentPaid,
        paymentDue:values.paymentDue,
        frontDeskExecutiveName:values.executiveName,
        customerSignature: values.customerSignature, 
      }
      // console.log('customer obj ',customerDetailsObj)
      try {
        if (matchRoomResponse === true) {
          // 🔹 Agar room already booked hai → Update API
          const response = await apiRequest({
            method: "POST",
            url: `${BASE_URL}/hotel/updateCustomerDetails/${customerDetailsObj.id}`,
            data: customerDetailsObj,
          });
          
          if (!response) return;
          // console.log("response in update obj is", response?.data);
          Toast.show({
            type: ALERT_TYPE.SUCCESS,
            title: "Guest Details Updated",
            textBody: `Room ${roomNo} `,
            autoClose:10000,
            containerStyle: {
              borderRadius: 16,
              marginHorizontal: 20,
              paddingVertical: 12,
              backgroundColor: "#16A34A", // soft success green
            },
            titleStyle: {
              fontSize: 15,
              fontWeight: "600",
              color: "#fff",
            },
            textBodyStyle: {
              fontSize: 13,
              color: "#E5E7EB",
            },
          });
          socket.emit("updateCustomerDetails", response?.data);
        } else {
          // 🔹 Agar room empty hai → Add API
          const response = await apiRequest({
            method: "POST",
            url: `${BASE_URL}/hotel/addCustomerDetails/${customerDetailsObj.id}`,
            data: customerDetailsObj,
          });
          
          if (!response) return;
          // console.log("response in add obj is", response?.data);
          Toast.show({
            type: ALERT_TYPE.SUCCESS,
            title: "Guest Checked In",
            textBody: `Room ${roomNo} assigned`,
            autoClose:10000,
            containerStyle: {
              borderRadius: 16,
              marginHorizontal: 20,
              paddingVertical: 12,
              backgroundColor: "#16A34A", // soft success green
            },
            titleStyle: {
              fontSize: 15,
              fontWeight: "600",
              color: "#fff",
            },
            textBodyStyle: {
              fontSize: 13,
              color: "#E5E7EB",
            },
          });
          socket.emit("addCustomerDetails", response?.data);
        }
      } catch (error) {
        console.error("Error in Add/Update Customer", error);
      }
      finally {
        setLoading(false);   // ✅ STOP LOADER (always runs)
      }

// console.log('customer detailss',customerDetailsObj)
        resetForm()
        setShowAlert(false)
        setShowTextField(false); 
        if(recentBookObj!=={}){
        dispatch(passDataObjSliceAcions.passDataObj({}))
        }
      }}
      innerRef={formikRef}
      >

 {({ handleChange, handleBlur, handleSubmit, values, errors, touched, setFieldValue })=>(
  <>
 <Modal visible={ passDataSelector?.type===true?passDataSelector.type:showAlert}  transparent animationType="fade">
 <Portal.Host>
  <View
    style={{
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: "rgba(0,0,0,0.5)",
    }}
  >
    <View
      style={{
        backgroundColor: "#fff",
        padding:20,
        borderRadius: 10,
        maxHeight: "60%", // Modal height limit for scrolling
        width: screenWidth * 0.9,
      }}
    >
    {matchRoomResponse === false ? (
  profile?.post !== "Housekeeping Staff" && (
    <Text style={{ textAlign:'center', fontSize:16, fontWeight:'bold' }}>
      Enter Guest Details
    </Text>
  )
) : showTextField === false ? (
  <Text style={{ textAlign:'center', fontSize:16, fontWeight:'bold' }}>
   Guest Summary
  </Text>
) : profile?.post !== "Housekeeping Staff" ? (
  <Text style={{ textAlign:'center', fontSize:16, fontWeight:'bold' }}>
    Update Guest Details
  </Text>
) : (
  <Text style={{ textAlign:'center', fontSize:16, fontWeight:'bold' }}>
  Guest Summary
  </Text>
)}

{voiceAssistantUI.modalOpened && (
  <Pressable
    onPress={() => {
      if (!voiceAssistantUI.recognizing && !voiceAssistantUI.processing) {
        dispatch(voiceCheckinActions.retryCurrentStep());
      }
    }}
    style={{
      backgroundColor: "#F3E8FF",
      borderWidth: 1,
      borderColor: "#6D21FF",
      borderRadius: 12,
      padding: 12,
      marginTop: 12,
      marginBottom: 10,
    }}
  >
    <View
      style={{
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        marginBottom: 6,
      }}
    >
      <Text
        style={{
          fontSize: 15,
          fontWeight: "bold",
          color: "#6D21FF",
        }}
      >
        Voice Assistant
      </Text>

      <Pressable
        onPress={() => {
          Speech.stop();
          dispatch(voiceCheckinActions.resetVoiceCheckin());
          dispatch(voiceToggleActions.closeVoiceAssist());
        }}
        hitSlop={12}
        style={{
          paddingHorizontal: 10,
          paddingVertical: 3,
          backgroundColor: "#E9D5FF",
          borderRadius: 6,
        }}
      >
        <Text
          style={{
            fontSize: 13,
            fontWeight: "bold",
            color: "#6D21FF",
          }}
        >
          Close
        </Text>
      </Pressable>
    </View>

    <Text style={{ color: "#222", marginBottom: 6 }}>
      {voiceAssistantUI.assistantReply}
    </Text>

    {voiceAssistantUI.transcript ? (
      <Text style={{ color: "#555", marginBottom: 6 }}>
        You said: {voiceAssistantUI.transcript}
      </Text>
    ) : null}

    <Text
      style={{
        color: voiceAssistantUI.recognizing ? "#16A34A" : "#666",
        fontWeight: "600",
      }}
    >
      {voiceAssistantUI.recognizing
        ? "Listening..."
        : voiceAssistantUI.processing
        ? "Processing..."
        : "Waiting..."}
    </Text>
  </Pressable>
)}

      {(matchRoomResponse === false || showTextField === true  ) ?
      <ScrollView
        ref={scrollViewRef}
        contentContainerStyle={{
          padding: 20,
          alignItems: "center",
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        scrollEnabled={scrollEnabled} 
      >
         { profile?.post === "Housekeeping Staff"?<View style={{alignItems:"center",justifyContent:"center"}}>

<Image
source={accessImg} 
style={{width:50,height:50,marginBottom:15}}
resizeMode="contain"
/>

<Text style={{fontSize:16,fontWeight:"bold",marginBottom:6}}>
Access Restricted
</Text>

<Text style={{textAlign:"center",color:"#6B7280"}}>
Housekeeping staff do not have permission to add guests.
</Text>

</View>:null}
       {profile?.post !== "Housekeeping Staff"? <View onLayout={(e) => { fieldPositionsRef.current.customerName = e.nativeEvent.layout.y; }} onTouchStart={() => handleFieldTouch('customerName')}>
        <TextInput
          label="Full Name"
          mode="outlined"
          style={{ width: screenWidth * 0.75, marginBottom: 10 }}
          onFocus={() => handleFieldTouch('customerName')}
          onTouchStart={() => handleFieldTouch('customerName')}
          onChangeText={handleChange('customerName')}
          onBlur={handleBlur('customerName')}
          value={values.customerName}
        />
        {touched.customerName && errors.customerName && <Text style={{ color: 'red', marginLeft: 12 }}>{errors.customerName}</Text>}
        </View>:null}

        {profile?.post !== "Housekeeping Staff"?<View onLayout={(e) => { fieldPositionsRef.current.customerAddress = e.nativeEvent.layout.y; }} onTouchStart={() => handleFieldTouch('customerAddress')}>
        <TextInput
          label="Address"
          mode="outlined"
          style={{ width: screenWidth * 0.75, marginBottom: 10 }}
          onFocus={() => handleFieldTouch('customerAddress')}
          onTouchStart={() => handleFieldTouch('customerAddress')}
          onChangeText={handleChange('customerAddress')}
          onBlur={handleBlur('customerAddress')}
          value={values.customerAddress}
        />
         {touched.customerAddress && errors.customerAddress && <Text style={{ color: 'red', marginLeft: 12 }}>{errors.customerAddress}</Text>}
        </View>:null}

        {profile?.post !== "Housekeeping Staff"?<View onLayout={(e) => { fieldPositionsRef.current.customerPhoneNumber = e.nativeEvent.layout.y; }} onTouchStart={() => handleFieldTouch('customerPhoneNumber')}>
        <TextInput
          label="Mobile Number"
          mode="outlined"
          style={{ width: screenWidth * 0.75, marginBottom: 10 }}
          keyboardType="phone-pad"
          onFocus={() => handleFieldTouch('customerPhoneNumber')}
          onTouchStart={() => handleFieldTouch('customerPhoneNumber')}
          onChangeText={handleChange('customerPhoneNumber')}
          onBlur={handleBlur('customerPhoneNumber')}
          value={values.customerPhoneNumber}
        />
         {touched.customerPhoneNumber && errors.customerPhoneNumber && <Text style={{ color: 'red', marginLeft: 12 }}>{errors.customerPhoneNumber}</Text>}
        </View>:null}

       {values.customerPhoneNumber?.trim().length > 0? <View onLayout={(e) => { fieldPositionsRef.current.customerEmail = e.nativeEvent.layout.y; }} onTouchStart={() => handleFieldTouch('customerEmail')}>
        <TextInput
          label="Email"
          mode="outlined"
          style={{ width: screenWidth * 0.75, marginBottom: 10 }}
          onFocus={() => handleFieldTouch('customerEmail')}
          onTouchStart={() => handleFieldTouch('customerEmail')}
          onChangeText={handleChange('customerEmail')}
          onBlur={handleBlur('customerEmail')}
          value={values.customerEmail}
        />
         {touched.customerEmail && errors.customerEmail && <Text style={{ color: 'red', marginLeft: 12 }}>{errors.customerEmail}</Text>}
        </View>:null}
      
        {values.customerPhoneNumber?.trim().length > 0?<View onLayout={(e) => { fieldPositionsRef.current.customerCity = e.nativeEvent.layout.y; }} onTouchStart={() => handleFieldTouch('customerCity')}>
        <TextInput
          label="City"
          mode="outlined"
          style={{ width: screenWidth * 0.75, marginBottom: 10 }}
          onFocus={() => handleFieldTouch('customerCity')}
          onTouchStart={() => handleFieldTouch('customerCity')}
          onChangeText={handleChange('customerCity')}
          onBlur={handleBlur('customerCity')}
          value={values.customerCity}
        />
         {touched.customerCity && errors.customerCity && <Text style={{ color: 'red', marginLeft: 12 }}>{errors.customerCity}</Text>}
        </View>:null}

        {values.customerPhoneNumber?.trim().length > 0 && (
  <View onLayout={(e) => { fieldPositionsRef.current.customerIdProof = e.nativeEvent.layout.y; }} style={{ width: screenWidth * 0.75, marginBottom: 10, marginTop: 5 }}>
    {/* //normala wala */}
    {/* <Dropdown
      label="ID Type"
      options={documentList}
      onSelect={(itemValue) =>
        setFieldValue('customerIdProof', itemValue)
      }
      value={values.customerIdProof}
      mode="outlined"
    /> */}
<Dropdown
  label="ID Type"
  options={documentList}
  onSelect={(itemValue) => {
    setFieldValue("customerIdProof", itemValue);
    setFieldValue("customerIdDetails", "");

    dispatch(
      voiceCheckinActions.idTypeSelected({
        guestType: "primary",
        field: "customerIdProof",
        value: itemValue,
      })
    );
  }}
  value={values.customerIdProof}
  mode="outlined"
/>
    {touched.customerIdProof && errors.customerIdProof && (
      <Text style={{ color: 'red', marginLeft: 5 }}>
        {errors.customerIdProof}
      </Text>
    )}

  </View>
)}

{values.customerIdProof !== '' && (
  <View onLayout={(e) => { fieldPositionsRef.current.customerIdDetails = e.nativeEvent.layout.y; }} onTouchStart={() => handleFieldTouch('customerIdDetails', null, values.customerIdProof)}>
    <TextInput
      label={`${values.customerIdProof} Details`}
      mode="outlined"
      style={{ width: screenWidth * 0.75, marginBottom: 10 }}
      keyboardType="default"
      onFocus={() => handleFieldTouch('customerIdDetails', null, values.customerIdProof)}
      onTouchStart={() => handleFieldTouch('customerIdDetails', null, values.customerIdProof)}
      onChangeText={(text) => {
        setFieldValue('customerIdDetails', text)
      }}
      value={values.customerIdDetails}
    />

    {touched.customerIdDetails && errors.customerIdDetails && (
      <Text style={{ color: 'red', marginLeft: 12 }}>
        {errors.customerIdDetails}
      </Text>
    )}
  </View>
)}


        {values.customerPhoneNumber?.trim().length > 0?<View onLayout={(e) => { fieldPositionsRef.current.totalCustomer = e.nativeEvent.layout.y; }} onTouchStart={() => handleFieldTouch('totalCustomer')}>
        <TextInput
          label="Number of Guests"
          mode="outlined"
          style={{ width: screenWidth * 0.75, marginBottom: 10 }}
                    keyboardType="phone-pad"
          onFocus={() => {
            guestCountDispatchedRef.current = false;
            handleFieldTouch('totalCustomer');
            dispatch(voiceCheckinActions.pauseForManualSelection());
          }}
          onTouchStart={() => handleFieldTouch('totalCustomer')}
          onChangeText={(text) => {
            guestCountDispatchedRef.current = false;
            handleChange('totalCustomer')(text);
        
            const count = parseInt(text || "0");
        
            if (count > 1) {
              const existing = values.extraCustomers || [];

              const newArr = Array.from({ length: count - 1 }, (_, i) => ({
                customerName: existing[i]?.customerName || "",
                customerAddress: existing[i]?.customerAddress || "",
                customerPhoneNumber: existing[i]?.customerPhoneNumber || "",
                customerIdProof: existing[i]?.customerIdProof || "",
                customerIdDetails: existing[i]?.customerIdDetails || "",
              }));
              setFieldValue("extraCustomers", newArr);
            } else {
              setFieldValue("extraCustomers", []);
            }

            if (guestCountTimerRef.current) {
              clearTimeout(guestCountTimerRef.current);
            }

            const cleanText = String(text || "").trim();
            const num = Number(cleanText);

            if (cleanText !== "" && Number.isInteger(num) && num >= 1 && num <= 10) {
              if (num >= 2 && num <= 10) {
                guestCountDispatchedRef.current = true;
                Keyboard.dismiss();
                dispatch(voiceCheckinActions.totalGuestsEntered(cleanText));
                dispatch(voiceCheckinActions.resumeAfterManualSelection());
              } else if (num === 1) {
                guestCountTimerRef.current = setTimeout(() => {
                  if (guestCountDispatchedRef.current) return;
                  guestCountDispatchedRef.current = true;
                  Keyboard.dismiss();
                  dispatch(voiceCheckinActions.totalGuestsEntered("1"));
                  dispatch(voiceCheckinActions.resumeAfterManualSelection());
                }, 800);
              }
            }
          }}
          onEndEditing={() => {
            if (guestCountTimerRef.current) {
              clearTimeout(guestCountTimerRef.current);
            }
            if (guestCountDispatchedRef.current) return;
            const count = String(values.totalCustomer || "").trim();
            const num = Number(count);
            if (count !== "" && Number.isInteger(num) && num >= 1 && num <= 10) {
              guestCountDispatchedRef.current = true;
              Keyboard.dismiss();
              dispatch(voiceCheckinActions.totalGuestsEntered(count));
              dispatch(voiceCheckinActions.resumeAfterManualSelection());
            }
          }}
          onSubmitEditing={() => {
            if (guestCountTimerRef.current) {
              clearTimeout(guestCountTimerRef.current);
            }
            if (guestCountDispatchedRef.current) return;
            const count = String(values.totalCustomer || "").trim();
            const num = Number(count);
            if (count !== "" && Number.isInteger(num) && num >= 1 && num <= 10) {
              guestCountDispatchedRef.current = true;
              Keyboard.dismiss();
              dispatch(voiceCheckinActions.totalGuestsEntered(count));
              dispatch(voiceCheckinActions.resumeAfterManualSelection());
            }
          }}
          onBlur={handleBlur('totalCustomer')}
          value={values.totalCustomer}
        />
          {touched.totalCustomer && errors.totalCustomer && <Text style={{ color: 'red', marginLeft: 12 }}>{errors.totalCustomer}</Text>}
        </View>:null}

        {values.extraCustomers?.map((item, index) => {
  const nameError =
    touched.extraCustomers?.[index]?.customerName &&
    errors.extraCustomers?.[index]?.customerName;

  const addressError =
    touched.extraCustomers?.[index]?.customerAddress &&
    errors.extraCustomers?.[index]?.customerAddress;

  const phoneError =
    touched.extraCustomers?.[index]?.customerPhoneNumber &&
    errors.extraCustomers?.[index]?.customerPhoneNumber;

  const aadharError =
    touched.extraCustomers?.[index]?.customerAadharNumber &&
    errors.extraCustomers?.[index]?.customerAadharNumber;

  return (
    <View
      key={index}
      onLayout={(e) => {
        extraGuestContainerYRef.current[index] = e.nativeEvent.layout.y;
      }}
      style={{ marginTop: 15 }}
    >

      <Text style={{ fontWeight: "bold", marginBottom: 5 }}>
        Extra Guest {index + 1}
      </Text>

      {/* ✅ NAME */}
      <View
        onLayout={(e) => {
          extraFieldPositionsRef.current[`${index}_customerName`] =
            e.nativeEvent.layout.y;
        }}
      >
      <TextInput
        label={`Full Name ${index + 1}`}
        mode="outlined"
        style={{ width: screenWidth * 0.75, marginBottom: 5 }}
        value={values.extraCustomers[index].customerName}
        onFocus={() => handleFieldTouch('customerName', index)}
        onTouchStart={() => handleFieldTouch('customerName', index)}
        onChangeText={(text) =>
          setFieldValue(`extraCustomers[${index}].customerName`, text)
        }

      />
      </View>
      {nameError && <Text style={{ color: "red" }}>{errors.extraCustomers[index].customerName}</Text>}

      {/* ✅ ADDRESS */}
      <View
        onLayout={(e) => {
          extraFieldPositionsRef.current[`${index}_customerAddress`] =
            e.nativeEvent.layout.y;
        }}
      >
      <TextInput
        label={`Address ${index + 1}`}
        mode="outlined"
        style={{ width: screenWidth * 0.75, marginBottom: 5 }}
        value={values.extraCustomers[index].customerAddress}
        onFocus={() => handleFieldTouch('customerAddress', index)}
        onTouchStart={() => handleFieldTouch('customerAddress', index)}
        onChangeText={(text) =>
          setFieldValue(`extraCustomers[${index}].customerAddress`, text)
        }
      />
      </View>
      {addressError && <Text style={{ color: "red" }}>{errors.extraCustomers[index].customerAddress}</Text>}

      {/* ✅ PHONE */}
      <View
        onLayout={(e) => {
          extraFieldPositionsRef.current[`${index}_customerPhoneNumber`] =
            e.nativeEvent.layout.y;
        }}
      >
      <TextInput
        label={`Mobile Number ${index + 1}`}
        mode="outlined"
        keyboardType="phone-pad"
        style={{ width: screenWidth * 0.75, marginBottom: 5 }}
        value={values.extraCustomers[index].customerPhoneNumber}
        onFocus={() => handleFieldTouch('customerPhoneNumber', index)}
        onTouchStart={() => handleFieldTouch('customerPhoneNumber', index)}
        onChangeText={(text) =>
          setFieldValue(`extraCustomers[${index}].customerPhoneNumber`, text)
        }
      />
      </View>
      {phoneError && <Text style={{ color: "red" }}>{errors.extraCustomers[index].customerPhoneNumber}</Text>}

<View
  onLayout={(e) => {
    extraFieldPositionsRef.current[`${index}_customerIdProof`] =
      e.nativeEvent.layout.y;
  }}
  style={{ width: screenWidth * 0.75, marginBottom: 10, marginTop: 5 }}
>
  <Dropdown
    label="ID Type"
    options={documentList}
    onSelect={(itemValue) => {
      setFieldValue(
        `extraCustomers[${index}].customerIdProof`,
        itemValue
      );

      setFieldValue(
        `extraCustomers[${index}].customerIdDetails`,
        ""
      );

      dispatch(
        voiceCheckinActions.idTypeSelected({
          guestType: "extra",
          index,
          field: "customerIdProof",
          value: itemValue,
        })
      );
    }}
    value={values.extraCustomers[index].customerIdProof}
    mode="outlined"
  />
</View>

{values.extraCustomers[index].customerIdProof !== '' && (
  <View
    onLayout={(e) => {
      extraFieldPositionsRef.current[`${index}_customerIdDetails`] =
        e.nativeEvent.layout.y;
    }}
  >
  <TextInput
    label={`${values.extraCustomers[index].customerIdProof} Details`}
    mode="outlined"
    style={{ width: screenWidth * 0.75, marginBottom: 10 }}
    value={values.extraCustomers[index].customerIdDetails}
    onFocus={() => handleFieldTouch('customerIdDetails', index, values.extraCustomers[index]?.customerIdProof)}
    onTouchStart={() => handleFieldTouch('customerIdDetails', index, values.extraCustomers[index]?.customerIdProof)}
    onChangeText={(text) =>
      setFieldValue(`extraCustomers[${index}].customerIdDetails`, text)
    }
  />
  </View>
)}

    </View>
  );
})}


        {values.customerPhoneNumber?.trim().length > 0?<View onLayout={(e) => { fieldPositionsRef.current.relation = e.nativeEvent.layout.y; }} onTouchStart={() => handleFieldTouch('relation')}>
        <TextInput
          label="Relation"
          mode="outlined"
          style={{ width: screenWidth * 0.75, marginBottom: 10 }}
          onFocus={() => handleFieldTouch('relation')}
          onTouchStart={() => handleFieldTouch('relation')}
          onChangeText={handleChange('relation')}
          onBlur={handleBlur('relation')}
          value={values.relation}
        />
        <Text style={{ textAlign:'right' }}>Not Mandatory</Text>
          {/* {touched.relation && errors.relation && <Text style={{ color: 'red', marginLeft: 12 }}>{errors.relation}</Text>} */}
        </View>:null}

        {values.customerPhoneNumber?.trim().length > 0?<View onLayout={(e) => { fieldPositionsRef.current.customerOccupation = e.nativeEvent.layout.y; }} onTouchStart={() => handleFieldTouch('customerOccupation')}>
        <TextInput
          label="Occupation"
          mode="outlined"
          style={{ width: screenWidth * 0.75, marginBottom: 10 }}
          onFocus={() => handleFieldTouch('customerOccupation')}
          onTouchStart={() => handleFieldTouch('customerOccupation')}
          onChangeText={handleChange('customerOccupation')}
          onBlur={handleBlur('customerOccupation')}
          value={values.customerOccupation}
        />
         {/* {touched.customerOccupation && errors.customerOccupation && <Text style={{ color: 'red', marginLeft: 12 }}>{errors.customerOccupation}</Text>} */}
         <Text style={{ textAlign:'right' }}>Not Mandatory</Text>
        </View>:null}
       
        {values.customerPhoneNumber?.trim().length > 0?<View onLayout={(e) => { fieldPositionsRef.current.customerDestination = e.nativeEvent.layout.y; }} onTouchStart={() => handleFieldTouch('customerDestination')}>
        <TextInput
          label="Destination"
          mode="outlined"
          style={{ width: screenWidth * 0.75, marginBottom: 10 }}
          onFocus={() => handleFieldTouch('customerDestination')}
          onTouchStart={() => handleFieldTouch('customerDestination')}
          onChangeText={handleChange('customerDestination')}
          onBlur={handleBlur('customerDestination')}
          value={values.customerDestination}
        />
         {/* {touched.customerDestination && errors.customerDestination && <Text style={{ color: 'red', marginLeft: 12 }}>{errors.customerDestination}</Text>} */}
         <Text style={{ textAlign:'right' }}>Not Mandatory</Text>
        </View>:null}
              

   
        {values.customerPhoneNumber?.trim().length > 0?<View onLayout={(e) => { fieldPositionsRef.current.reasonToStay = e.nativeEvent.layout.y; }} onTouchStart={() => handleFieldTouch('reasonToStay')}>
        <TextInput
          label="Purpose of Visit"
          mode="outlined"
          style={{ width: screenWidth * 0.75, marginBottom: 10 }}
          onFocus={() => handleFieldTouch('reasonToStay')}
          onTouchStart={() => handleFieldTouch('reasonToStay')}
          onChangeText={handleChange('reasonToStay')}
          onBlur={handleBlur('reasonToStay')}
          value={values.reasonToStay}
        />
         {/* {touched.reasonToStay && errors.reasonToStay && <Text style={{ color: 'red', marginLeft: 12 }}>{errors.reasonToStay}</Text>} */}
         <Text style={{ textAlign:'right' }}>Not Mandatory</Text>
        </View>:null}
      
       {values.customerPhoneNumber?.trim().length > 0?<View onLayout={(e) => { fieldPositionsRef.current.checkInDate = e.nativeEvent.layout.y; }}>
      {/* Date Field */}
      <Pressable
  onPress={() => {
    dispatch(voiceCheckinActions.pauseForManualSelection());
    setShowDatePicker(true);
  }}
>
        <TextInput
          label="Check In Date"
          mode="outlined"
          value={values.checkInDate}
          placeholder="Check In Date"
          editable={false}
          pointerEvents="none"
          style={{ width: screenWidth * 0.75, marginBottom: 10 }}
        />
      </Pressable>
      {touched.checkInDate && errors.checkInDate && (
  <Text style={{ color: 'red' }}>{errors.checkInDate}</Text>
)}
    </View>:null}
  
      {values.customerPhoneNumber?.trim().length > 0?<View onLayout={(e) => { fieldPositionsRef.current.checkInTime = e.nativeEvent.layout.y; }}>
        <Pressable
  onPress={() => {
    dispatch(voiceCheckinActions.pauseForManualSelection());
    setShowTimePicker(true);
  }}
  style={{ marginTop: 10 }}
>
        <TextInput
          label="Check In Time"
          mode="outlined"
          value={
            values.checkInTime &&
            !isNaN(new Date(values.checkInTime).getTime())
              ? new Date(values.checkInTime).toLocaleTimeString("en-IN", {
                  hour: "2-digit",
                  minute: "2-digit",
                  hour12: true,
                })
              : ""
          }
          placeholder="Check In Time"
          editable={false}
          pointerEvents="none"
          style={{ width: screenWidth * 0.75, marginBottom: 10 }}
        />
      </Pressable>
      {touched.checkInTime && errors.checkInTime && (
  <Text style={{ color: 'red' }}>{errors.checkInTime}</Text>
)}

      </View>:null}

      {/* Date Picker */}
      {showDatePicker && (
        <DateTimePicker
        value={values.checkInDate ? new Date(values.checkInDate.split("/").reverse().join("-")) : new Date()}
          mode="date"
          onChange={(event, selectedDate) => {
            setShowDatePicker(false);
          
            if (selectedDate && event?.type !== "dismissed") {
              setFieldValue(
                "checkInDate",
                selectedDate.toLocaleDateString("en-GB")
              );
          
              dispatch(voiceCheckinActions.resumeAfterManualSelection());
          
              dispatch(
                voiceCheckinActions.pickerSelected({
                  field: "checkInDate",
                })
              );
            } else {
              dispatch(voiceCheckinActions.resumeAfterManualSelection());
            }
          }}
        />
      )}

      {/* Time Picker */}
      {showTimePicker && (
        <DateTimePicker
        value={values.checkInTime ? new Date(values.checkInTime) : new Date()}
          mode="time"
          onChange={(event, selectedCheckInTime) => {
            setShowTimePicker(false);
          
            if (selectedCheckInTime && event?.type !== "dismissed") {
              setFieldValue(
                "checkInTime",
                selectedCheckInTime.toISOString()
              );
          
              dispatch(voiceCheckinActions.resumeAfterManualSelection());
          
              dispatch(
                voiceCheckinActions.pickerSelected({
                  field: "checkInTime",
                })
              );
            } else {
              dispatch(voiceCheckinActions.resumeAfterManualSelection());
            }
          }}
        />
      )}

{showDatesPicker && (
        <DateTimePicker
        value={values.checkOutDate ? new Date(values.checkOutDate.split("/").reverse().join("-")) : new Date()}
          mode="date"
          onChange={(event, selectedOutDate) => {
            setShowDatesPicker(false);
          
            if (selectedOutDate && event?.type !== "dismissed") {
              setFieldValue(
                "checkOutDate",
                selectedOutDate.toLocaleDateString("en-GB")
              );
          
              dispatch(voiceCheckinActions.resumeAfterManualSelection());
          
              dispatch(
                voiceCheckinActions.pickerSelected({
                  field: "checkOutDate",
                })
              );
            } else {
              dispatch(voiceCheckinActions.resumeAfterManualSelection());
            }
          }}
        />
      )}

      {/* Time Picker */}
      {showTimesPicker && (
        <DateTimePicker
        value={values.personalCheckOutTime ? new Date(values.personalCheckOutTime) : new Date()}
        mode="time"
        onChange={(event, personalSelectedCheckOutTime) => {
          setShowTimesPicker(false);
        
          if (personalSelectedCheckOutTime && event?.type !== "dismissed") {
            setFieldValue(
              "personalCheckOutTime",
              personalSelectedCheckOutTime.toISOString()
            );
        
            dispatch(voiceCheckinActions.resumeAfterManualSelection());
        
            dispatch(
              voiceCheckinActions.pickerSelected({
                field: "personalCheckOutTime",
              })
            );
          } else {
            dispatch(voiceCheckinActions.resumeAfterManualSelection());
          }
        }}
        />
      )}

         {values.customerPhoneNumber?.trim().length > 0?<View onLayout={(e) => { fieldPositionsRef.current.checkOutDate = e.nativeEvent.layout.y; }}>
          <Pressable
  onPress={() => {
    dispatch(voiceCheckinActions.pauseForManualSelection());
    setShowDatesPicker(true);
  }}
>
        <TextInput
          label="Check Out Date"
          mode="outlined"
          value={values.checkOutDate}
          placeholder="Check Out Date"
          editable={false}
          pointerEvents="none"
          style={{ width: screenWidth * 0.75, marginBottom: 10 }}
        />
      </Pressable>
      {touched.checkOutDate && errors.checkOutDate && (
  <Text style={{ color: 'red' }}>{errors.checkOutDate}</Text>
)}

    </View>:null}
    
    {values.customerPhoneNumber?.trim().length > 0 ? (
  <View onLayout={(e) => { fieldPositionsRef.current.personalCheckOutTime = e.nativeEvent.layout.y; }}>
    <Pressable   onPress={() => {
    dispatch(voiceCheckinActions.pauseForManualSelection());
    setShowTimesPicker(true);
  }} style={{ marginTop: 10 }}>
      <TextInput
        label="Personal Check Out Time"
        mode="outlined"
        value={
          values.personalCheckOutTime &&
          !isNaN(new Date(values.personalCheckOutTime).getTime())
            ? new Date(values.personalCheckOutTime).toLocaleTimeString("en-IN", {
                hour: "2-digit",
                minute: "2-digit",
                hour12: true,
              })
            : ""
        }
        placeholder="Personal Check Out Time"
        editable={false}
        pointerEvents="none"
        style={{ width: screenWidth * 0.75, marginBottom: 10 }}
      />
    </Pressable>
    {touched.personalCheckOutTime && errors.personalCheckOutTime && (
      <Text style={{ color: "red" }}>{errors.personalCheckOutTime}</Text>
    )}
  </View>
) : null}

       {values.customerPhoneNumber?.trim().length > 0?<View>

        <TextInput
          label="Check Out Time"
          mode="outlined"
          value={
            hotelDetailSelector?.checkOutTime
          }
          placeholder="Check Out Time"
          editable={false}
          pointerEvents="none"
          style={{ width: screenWidth * 0.75, marginBottom: 10 }}
        />
      
      </View>:null}
      {values.customerPhoneNumber?.trim().length > 0?<View onLayout={(e) => { fieldPositionsRef.current.totalPayment = e.nativeEvent.layout.y; }} onTouchStart={() => handleFieldTouch('totalPayment')}>
        <TextInput
          label="Total Amount"
          mode="outlined"
          keyboardType="phone-pad"
          style={{ width: screenWidth * 0.75, marginBottom: 10 }}
          onFocus={() => handleFieldTouch('totalPayment')}
          onTouchStart={() => handleFieldTouch('totalPayment')}
          // onChangeText={handleChange('totalPayment')}
          onChangeText={(text) => {
            handleChange('totalPayment')(text);
          
            const total = parseFloat(text || "0");
            const paid = parseFloat(values.paymentPaid || "0");
          
            const due = total - paid;
          
            setFieldValue('paymentDue', due >= 0 ? String(due) : "0");
          }}
          onBlur={handleBlur('totalPayment')}
          value={values.totalPayment}
        />
          {touched.totalPayment && errors.totalPayment && <Text style={{ color: 'red', marginLeft: 12 }}>{errors.totalPayment}</Text>}
        </View>:null}

        {values.customerPhoneNumber?.trim().length > 0?<View onLayout={(e) => { fieldPositionsRef.current.paymentPaid = e.nativeEvent.layout.y; }} onTouchStart={() => handleFieldTouch('paymentPaid')}>
        <TextInput
          label="Amount Paid"
          mode="outlined"
          keyboardType="phone-pad"
          style={{ width: screenWidth * 0.75, marginBottom: 10 }}
          onFocus={() => handleFieldTouch('paymentPaid')}
          onTouchStart={() => handleFieldTouch('paymentPaid')}
          onChangeText={(text) => {
            handleChange('paymentPaid')(text);
          
            const total = parseFloat(values.totalPayment || "0");
            const paid = parseFloat(text || "0");
          
            const due = total - paid;
          
            setFieldValue('paymentDue', due >= 0 ? String(due) : "0");
          }}
          onBlur={handleBlur('paymentPaid')}
          value={values.paymentPaid}
        />
          {touched.paymentPaid && errors.paymentPaid && <Text style={{ color: 'red', marginLeft: 12 }}>{errors.paymentPaid}</Text>}
        </View>:null}
     
        {values.customerPhoneNumber?.trim().length > 0 && recentBookObj?.advancePayment?<View>
        <TextInput
          label="Advance Payment"
          mode="outlined"
          style={{ width: screenWidth * 0.75, marginBottom: 10 }}
          value={recentBookObj?.advancePayment}
          editable={false}
          pointerEvents="none"
        />
          
        </View>:null}

        {values.customerPhoneNumber?.trim().length > 0?<View>
        <TextInput
        label="Amount Due"
        mode="outlined"
        keyboardType="phone-pad"
        style={{ width: screenWidth * 0.75, marginBottom: 10 }}
        value={values.paymentDue}
        editable={false}
        pointerEvents="none"
/>
          {touched.paymentDue && errors.paymentDue && <Text style={{ color: 'red', marginLeft: 12 }}>{errors.paymentDue}</Text>}
        </View>:null}

      {values.customerPhoneNumber?.trim().length > 0? <View>
    <TextInput
      label="Front Desk Executive Name"
      mode="outlined"
      style={{ width: screenWidth * 0.75, marginBottom: 10 }}
      value={values.executiveName}
      editable={false}
      pointerEvents="none"
    />

    {touched.executiveName && errors.executiveName && (
      <Text style={{ color: 'red', marginLeft: 12 }}>
        {errors.executiveName}
      </Text>
    )}
  </View>:null}
  {values.customerPhoneNumber?.trim().length > 0 && !filterCustomerObj?.customerSignature ? (
  <View onLayout={(e) => { fieldPositionsRef.current.customerSignature = e.nativeEvent.layout.y; }}>
<Pressable
  onPress={() => {
    Keyboard.dismiss();

    if (voiceAssistantUI?.modalOpened) {
      dispatch(voiceCheckinActions.pauseForManualSelection());
    }

    setShowSignaturePad(true);
  }}
>
      <TextInput
        label="Customer Signature"
        mode="outlined"
        style={{ width: screenWidth * 0.75, marginBottom: 10 }}
        value={values.customerSignature ? "Signature Captured" : ""}
        editable={false}
        pointerEvents="none"
      />
    </Pressable>
    {touched.customerSignature && errors.customerSignature && (
      <Text style={{ color: "red", marginLeft: 12 }}>
        {errors.customerSignature}
      </Text>
    )}
  </View>
) : null}

{showSignaturePad && (
  <View
    style={{
      height: 260,
      width: screenWidth * 0.75,
      borderWidth: 2,
      borderColor: "#ccc",
      borderRadius: 6,
      backgroundColor: "#fff",
      paddingBottom: 8,
    }}
  >
    <View
      style={{ flex: 1, width: "100%" }}
      onTouchStart={() => setScrollEnabled(false)}
      onTouchEnd={() => setScrollEnabled(true)}
      onTouchCancel={() => setScrollEnabled(true)}
    >
      <SignatureScreen
        key={signaturePadKey}
        ref={ref}
        androidLayerType="hardware"
        nestedScrollEnabled={true}
        penColor="#000000"
        backgroundColor="#ffffff"
        onOK={(sig) => {
          setFieldValue("customerSignature", sig);
          setShowSignaturePad(false);
          setScrollEnabled(true);

          if (voiceAssistantUI?.modalOpened) {
            dispatch(voiceCheckinActions.resumeAfterManualSelection());
          }
        }}
        onClear={() => {
          setFieldValue("customerSignature", "");
        }}
        onBegin={() => {
          setScrollEnabled(false);
        }}
        onEnd={() => {
          setScrollEnabled(true);
        }}
        onError={(error) => {
          setScrollEnabled(true);
          console.log("Signature canvas error:", error);
        }}
        webviewProps={{
          overScrollMode: "never",
          scrollEnabled: false,
          injectedJavaScript: `
            (function() {
              function ensureCanvasReady() {
                if (typeof resizeCanvas === 'function' && typeof canvas !== 'undefined' && canvas && canvas.clientWidth > 0 && canvas.clientHeight > 0) {
                  var ratio = Math.max(window.devicePixelRatio || 1, 1);
                  if (canvas.width === 0 || canvas.height === 0 || Math.abs(canvas.width - canvas.clientWidth * ratio) > 2) {
                    resizeCanvas();
                  }
                }
              }
              ensureCanvasReady();
              setTimeout(ensureCanvasReady, 150);
              window.addEventListener('resize', ensureCanvasReady);
            })();
            true;
          `,
        }}
        autoClear={false}
        descriptionText="Apna Signature yaha karein"
        webStyle={`
          .m-signature-pad--footer {
            display: none;
            margin: 0px;
          }

          body, html {
            width: 100%;
            height: 100%;
            margin: 0;
            padding: 0;
            background-color: #ffffff;
          }

          .m-signature-pad {
            box-shadow: none;
            border: none;
            border-radius: 0;
          }

          .m-signature-pad--body {
            border: none;
          }

          .m-signature-pad--body canvas {
            width: 100%;
            height: 100%;
            touch-action: none;
          }
        `}
      />
    </View>

    <View
      style={{
        flexDirection: "row",
        justifyContent: "center",
        gap: 10,
        marginTop: 9,
      }}
    >
      <Button
        mode="outlined"
        onPress={() => {
          ref.current?.clearSignature();
          setFieldValue("customerSignature", "");
        }}
      >
        Clear
      </Button>

      <Button
        mode="contained"
        onPress={() => {
          ref.current?.readSignature();
        }}
      >
        Save
      </Button>

    
    </View>
  </View>
)}
     
      </ScrollView>
      :
      <ScrollView 
      contentContainerStyle={{
        padding:10,
        // alignItems: "center",
      }}
      >
        
     <View>
     <View style={{flexDirection:"row",gap:6,paddingTop:10}}>
        <Text>Room Type : </Text>
       <Text>{roomType}</Text>
      </View>
      <View style={{flexDirection:"row",gap:6,paddingTop:15,width: "100%",
    alignItems: "flex-start"}}>
        <Text>Full Name : </Text>
       <Text style={{ flex: 1,flexShrink: 1}}>{filterCustomerObj.customerName}</Text>
      </View>
      <View style={{flexDirection:"row",gap:6,paddingTop:15,width: "100%",
    alignItems: "flex-start"}}>
        <Text>Address : </Text>
       <Text style={{ flex: 1,flexShrink: 1}}>{filterCustomerObj.customerAddress}</Text>
      </View>
      <View style={{flexDirection:"row",gap:6,paddingTop:15}}>
        <Text>Mobile Number : </Text>
       <Text>{filterCustomerObj.customerPhoneNumber}</Text>
      </View>
      <View style={{flexDirection:"row",gap:6,paddingTop:15}}>
        <Text>Email : </Text>
       <Text>{filterCustomerObj.customerEmail}</Text>
      </View>
      <View style={{flexDirection:"row",gap:6,paddingTop:15,width: "100%",
    alignItems: "flex-start"}}>
        <Text>City : </Text>
       <Text style={{ flex: 1,flexShrink: 1}}>{filterCustomerObj.customerCity}</Text>
      </View>
      <View style={{flexDirection:"row",gap:6,paddingTop:15,width: "100%",
    alignItems: "flex-start"}}>
        <Text>ID Type : </Text>
       <Text style={{ flex: 1,flexShrink: 1}}>{filterCustomerObj.customerIdProof}</Text>
      </View>
      <View style={{flexDirection:"row",gap:6,paddingTop:15,width: "100%",
    alignItems: "flex-start"}}>
        <Text>ID Details : </Text>
       <Text style={{flex: 1,flexShrink: 1}} >{filterCustomerObj.customerIdDetails}</Text>
      </View>
      <View style={{flexDirection:"row",gap:6,paddingTop:15}}>
        <Text>Number of Guests : </Text>
       <Text>{filterCustomerObj.totalCustomer}</Text>
      </View>
      {
      filterCustomerObj?.extraCustomers?.map((customer)=>{
        return (
          <>
          <View style={{marginTop:15}}>
            <Text>{customer?.extraCustomerLabel} </Text>
            <View style={{flexDirection:"row",gap:6,paddingTop:10,width: "100%",
    alignItems: "flex-start"}}>
            <Text>Full Name : </Text>
       <Text style={{flex: 1,flexShrink: 1}} >{customer?.customerName}</Text>
            </View>
            <View style={{flexDirection:"row",gap:6,paddingTop:10,width: "100%",
    alignItems: "flex-start"}}>
            <Text>Address : </Text>
       <Text style={{flex: 1,flexShrink: 1}} >{customer?.customerAddress}</Text>
            </View>
            <View style={{flexDirection:"row",gap:6,paddingTop:10}}>
            <Text>Mobile Number : </Text>
       <Text>{customer?.customerPhoneNumber}</Text>
            </View>
            <View style={{flexDirection:"row",gap:6,paddingTop:10}}>
            <Text>ID Type : </Text>
       <Text>{customer?.customerIdProof}</Text>
            </View>
            <View style={{flexDirection:"row",gap:6,paddingTop:10}}>
            <Text>ID Details : </Text>
       <Text>{customer?.customerIdDetails}</Text>
            </View>
          </View>
          </>
        )
      })
    }
      <View style={{flexDirection:"row",gap:6,paddingTop:15,width: "100%",
    alignItems: "flex-start"}}>
        <Text>Relation : </Text>
       <Text style={{ flex: 1,flexShrink: 1}}>{filterCustomerObj.relation}</Text>
      </View>
       <View style={{flexDirection:"row",gap:6,paddingTop:15,width: "100%",
    alignItems: "flex-start"}}>
        <Text>Occupation: </Text>
       <Text style={{flex: 1,flexShrink: 1}}>{filterCustomerObj.customerOccupation}</Text>
      </View>
      <View style={{flexDirection:"row",gap:6,paddingTop:15,width: "100%",
    alignItems: "flex-start"}}>
        <Text>Destination: </Text>
       <Text style={{flex: 1,flexShrink: 1}}>{filterCustomerObj.customerDestination}</Text>
      </View>

   
      <View style={{flexDirection:"row",gap:6,paddingTop:15}}>
        <Text>Purpose of Visit: </Text>
       <Text>{filterCustomerObj.reasonToStay}</Text>
      </View>
      <View style={{flexDirection:"row",gap:6,paddingTop:15}}>
        <Text>Check In Date : </Text>
       <Text>{filterCustomerObj.checkInDate}</Text>
      </View>
      <View style={{flexDirection:"row",gap:6,paddingTop:15}}>
        <Text>Check In Time : </Text>
       <Text>{filterCustomerObj.checkInTime}</Text>
      </View>
      <View style={{flexDirection:"row",gap:6,paddingTop:15}}>
        <Text>Check Out Date : </Text>
       <Text>{filterCustomerObj.checkOutDate}</Text>
      </View>
      <View style={{flexDirection:"row",gap:6,paddingTop:15}}>
        <Text>Check Out Time : </Text>
       <Text>{filterCustomerObj.checkOutTime}</Text>
      </View>
      <View style={{flexDirection:"row",gap:6,paddingTop:15}}>
        <Text>Personal Check Out Time : </Text>
       <Text>{filterCustomerObj.personalCheckOutTime}</Text>
      </View>
      <View style={{flexDirection:"row",gap:6,paddingTop:15}}>
        <Text>Total Amount : </Text>
       <Text>{filterCustomerObj.totalPayment}</Text>
      </View>
      <View style={{flexDirection:"row",gap:6,paddingTop:15}}>
        <Text>Amount Paid : </Text>
       <Text>{filterCustomerObj.paymentPaid}</Text>
      </View>
      <View style={{flexDirection:"row",gap:6,paddingTop:15}}>
        <Text>Amount Due : </Text>
       <Text>{filterCustomerObj.paymentDue}</Text>
      </View>
      <View style={{flexDirection:"row",gap:6,paddingTop:15}}>
        <Text>Front Desk Executive Name : </Text>
       <Text>{filterCustomerObj.frontDeskExecutiveName}</Text>
      </View>
      <View style={{ paddingTop: 15 }}>
  <Text>Customer Signature : </Text>
  {filterCustomerObj.customerSignature ? (
    <Image
      source={{ uri: filterCustomerObj.customerSignature }}
      style={{ width: 150, height: 100, resizeMode: "contain", borderWidth:1, borderColor:"#ccc",marginTop:10 }}
    />
  ) : (
    <Text>No signature found</Text>
  )}
</View>

     </View> 
      </ScrollView>
      }
        <View style={{flexDirection:"row",justifyContent:'space-between'}}>
       {(matchRoomResponse === false || showTextField === true) && profile?.post !== "Housekeeping Staff" ?(<View style={{ width: '50%', overflow: 'hidden' }}>
            <Button
                      mode="contained"
                      onPress={handleSubmit}
                      style={{
                        height: 50, // Set the desired height
                        borderRadius:11,
                        color: '#FFFFFF',
                         fontSize: 16, 
                         justifyContent:'center',
                         marginTop: 20,
                         marginLeft: 12,
                         marginRight: 20,
                      }}
                      buttonColor="#007BFF"
                    >
       {
                    loading?
                    <ActivityIndicator color="#fff" />
                    :'Check In'
                   }
                    </Button>
          </View>):
       (profile?.post!=="Housekeeping Staff"?<View style={{ width: '50%', overflow: 'hidden' }}>
          <Button
                    mode="contained"
                    style={{
                      height: 50, // Set the desired height
                      borderRadius:11,
                      color: '#FFFFFF',
                       fontSize: 16, 
                       justifyContent:'center',
                       marginTop: 20,
                       marginLeft: 12,
                       marginRight: 20,
                    }}
                    buttonColor="rgba(234, 88, 12, 1)"
                    onPress={()=>updateCustomerDetailsData()}
                  >
         Update
                  </Button>
        </View>:null)
          }
          {
            (matchRoomResponse===true && showTextField==false) && (profile?.post!=="Housekeeping Staff")?   <View style={{ width: '50%', overflow: 'hidden' }}>
            <Button
                      mode="contained"  
                      loading={loading}
                      style={{
                        height: 50, // Set the desired height
                        borderRadius:11,
                        color: '#FFFFFF',
                         fontSize: 16, 
                         justifyContent:'center',
                         marginTop: 20,
                         marginLeft: 12,
                         marginRight: 20,
                      }}
                      buttonColor="#DC3545"
                      onPress={()=>deleteCustomerDetails(filterCustomerObj?._id)}
                    >
 {
                    loading?
                    <ActivityIndicator color="#fff" />
                    :'Checkout'
                   }
                    </Button>
          </View>:null
          }
          {(matchRoomResponse === false || showTextField === true) ?<View style={{ width: '50%', overflow: 'hidden',
          marginLeft:`${ profile?.post === "Housekeeping Staff"?70:''}`}}>
            <Button
                      mode="contained"
                      style={{
                        height: 50, // Set the desired height
                        borderRadius:11,
                        color: '#FFFFFF',
                         fontSize: 16, 
                         justifyContent:'center',
                         marginTop: 20,
                         marginLeft: 12,
                         marginRight: 20,
                      }}
                      buttonColor="#6C757D"
                      onPress={() => {
                        setShowAlert(false);
                        dispatch(passDataObjSliceAcions.passDataObj({}));
                        formikRef.current?.resetForm(); // Form reset
                        setShowSignaturePad(false);
                        setScrollEnabled(true);
                        setSignaturePadKey((prev) => prev + 1);
                        ref.current?.clearSignature();
                        Speech.stop();
                        dispatch(voiceCheckinActions.resetVoiceCheckin());
                        if (voiceAssistantUI?.modalOpened) {
                          dispatch(voiceToggleActions.closeVoiceAssist());
                        }
                      }}
                    >
  {profile?.post === "Housekeeping Staff"?'Close':'Cancel'}
                    </Button>
          </View>:null}
        </View>
        <View style={{flexDirection:'row',justifyContent:'center'}}>
        {matchRoomResponse===true && showTextField===false?<View style={{ width: '50%', overflow: 'hidden' }}>
            <Button
                      mode="contained"
                      style={{
                        height: 50, // Set the desired height
                        borderRadius:11,
                        color: '#FFFFFF',
                         fontSize: 16, 
                         justifyContent:'center',
                         marginTop: 20,
                         marginLeft: 12,
                         marginRight: 20,
                      }}
                      buttonColor="#6C757D"
                      onPress={() => {
                        setShowAlert(false);
                        formikRef.current?.resetForm(); // Form reset
                        setShowSignaturePad(false);
                        setScrollEnabled(true);
                        setSignaturePadKey((prev) => prev + 1);
                        ref.current?.clearSignature();
                        Speech.stop();
                        dispatch(voiceCheckinActions.resetVoiceCheckin());
                        if (voiceAssistantUI?.modalOpened) {
                          dispatch(voiceToggleActions.closeVoiceAssist());
                        }
                      }}
                    >
   {profile?.post === "Housekeeping Staff"?'Close':'Cancel'}
                    </Button>
          </View>:null}
        </View>
       
    </View>
  </View>
 </Portal.Host>
  
</Modal>


  </>
 )}
    </Formik>
    </>
)
}
export default CustomerDetailModal