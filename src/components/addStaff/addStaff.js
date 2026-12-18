import { View,Image,ScrollView,KeyboardAvoidingView, Platform,Text,ActivityIndicator } from "react-native"
import { TextInput,Button } from 'react-native-paper';
import { ALERT_TYPE, Toast } from 'react-native-alert-notification';
import { useSelector,useDispatch } from "react-redux";
import { useState } from "react";
import { Dropdown } from 'react-native-paper-dropdown';
import {  staffPostList } from "../../utils/signUpData";
import avatar from '../../../assets/AllIcons/avatar.png'
import * as ImagePicker from 'expo-image-picker';
import io from "socket.io-client";
import axios from "axios";
import { planScreenActions } from "../../Redux/Slice/planScreenSlice/planScreenSlice";
import { BASE_URL } from "../../Redux/axios/config";

import {
  apiRequest
} from "../common/refresh/refreshAccessToken";


const socket = io.connect(BASE_URL)
const AddStaff=({profile,notifyTokenArray, hotelId,planStatus,paymentActiveSelector,hotelName,accessToken,refreshToken})=>{
  // console.log('payment select',paymentActiveSelector)
  // console.log('plan status',planStatus)
// console.log('refresh token staff',refreshToken)
  const dispatch=useDispatch()
  const hotelDetailSelector=useSelector((state)=>state.getHotelDetails.getHotelDetailsObj.hotelObj)
  const [staffName,setStaffName]=useState('')
  const [staffPhoneNumber,setStaffPhoneNumber]=useState('')
  const [staffAddress,setStaffAddress]=useState('')
  const [staffPost,setStaffPost]=useState('')
  const [staffImage,setStaffImage]=useState('')
  const [staffEmail,setStaffEmail]=useState('')
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  
  const validate = () => {
    let newErrors = {};

    if (!staffName.trim()) {
      newErrors.staffName = "Staff Name is required";
    } else if (staffName.length < 6) {
      newErrors.staffName = "Staff Name must be at least 6 characters";
    }

    if (!staffPhoneNumber.trim()) {
      newErrors.staffPhone = "Staff Mobile Number is required";
    } else if (!/^\d{10}$/.test(staffPhoneNumber)) {
      newErrors.staffPhone = "Staff Mobile Number must be 10 digits";
    }

    if (!staffAddress.trim()) {
      newErrors.staffAddress = "Staff Address is required";
    }
    if (!staffEmail.trim()) {
      newErrors.staffEmail = "Staff Email is required";
    }

    if (!staffPost) {
      newErrors.staffPost = "Staff Post is required";
    }
    if (!staffImage) {
      newErrors.staffImage = "Staff Image is required";
    }
  
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0; // true agar koi error nahi hai
  };



  const uploadStaffImage = async () => {
    try {
      let permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permissionResult.granted) {
        alert("Permission to access media library is required!");
        return;
      }

      let result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 1
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const selectedImage = result.assets[0];
        setStaffImage(selectedImage.uri);
      } else {
        console.log('No image selected or operation canceled.');
      }
    } catch (error) {
      console.log('Error during image picking:', error);
    }
  };

  
  const addStaffHandler = async () => {

    // 🔒 Subscription Check (Same)
    if (planStatus !== "free" && paymentActiveSelector.activeSubscription == null) {
      dispatch(planScreenActions.planScreenVisibleToggle());
      return;
    }
    // ❌ Validation Check (Same)
    if (!validate()) return;
    setLoading(true); 
  
    // ✅ FormData builder so retries get a fresh FormData and updated accessToken
    const buildStaffFormData = (tokenToUse) => {
      const formData = new FormData();
      formData.append("staffName", staffName);
      formData.append("staffPhone", staffPhoneNumber);
      formData.append("staffAddress", staffAddress);
      formData.append("staffEmail", staffEmail);
      formData.append("staffPost", staffPost);
      formData.append("hotelId", hotelDetailSelector?._id);
      formData.append("accessToken", tokenToUse);

      if (staffImage) {
        const imageUri = staffImage;
        const fileName = imageUri.split("/").pop();
        const fileType = "image/jpeg";

        formData.append("staffImg", {
          uri: imageUri,
          type: fileType,
          name: fileName,
        });
      }

      formData.append("personName", profile.name);
      formData.append("imgUrl", profile.image);
      formData.append("message", "added new staff");
      return formData;
    };

  

    try {
      const response = await apiRequest({

        method: "POST",
  
        url: `${BASE_URL}/hotel/addStaff`,
  
        // Retry hone par fresh FormData banega
        data: (token) => buildStaffFormData(token),
  
        headers: {
          "Content-Type": "multipart/form-data",
        },
  
      }, refreshToken);
  
      // Session expired hone par aage execute nahi hoga
      if (!response) return;
  
 
      // console.log("response in staff", response.data);
  
      // ✅ FAST USER FEEL: Toast instantly
      Toast.show({
        type: ALERT_TYPE.SUCCESS,
        title: `New staff added`,
        autoClose:3000,
        containerStyle: {
          borderRadius: 16,
          marginHorizontal: 20,
          paddingVertical: 12,
          backgroundColor: "#1F2937", // professional dark
        },
        titleStyle: {
          fontSize: 15,
          fontWeight: "600",
          color: "#FFFFFF",
        },
      });
      // ✅ FAST USER FEEL: Form reset instantly
      setStaffName("");
      setStaffAddress("");
      setStaffEmail("")
      setStaffPhoneNumber("");
      setStaffImage("");
      setStaffPost("");
      setErrors({});
  
      // ✅ Now heavy work same function ke andar chalega
      setTimeout(async () => {
  
        // 🔔 Notification (Same)
        // await sendNotificationToAll();
        await sendNotificationToAll(staffPhoneNumber);
        // 🔥 Socket Emit (Same)
        socket.emit("addStaffOwnerObj", response?.data);
  
      }, 300); // small delay so UI becomes fast
  
    } catch (error) {
      console.error("Error in Add/Update Staff", error.message);
    }
    finally {
      setLoading(false);   // ✅ STOP LOADER (always runs)
    }
  };
  
  const chunkArray = (array, size) => {
    const chunks = [];
    for (let i = 0; i < array.length; i += size) {
    chunks.push(array.slice(i, i + size));
    }
    return chunks;
    };

  const sendNotificationToAll = async (newStaffPhone) => {
    if (!Array.isArray(notifyTokenArray) || notifyTokenArray.length === 0) {
    return;
    }
    
    try {
    const tokenChunks = chunkArray(notifyTokenArray, 100);
    const deadTokens = [];
    for (const chunk of tokenChunks) {
    const messages = chunk.map(token => ({
    to: token,
    sound: 'default',
    title: 'Profile Notification 🔔',
    body: `${profile?.name} added a new staff member to ${hotelName} 🚀`,
    // data: {
    //   type: 'PROFILE_ADDED',
    // },
    data: {
      type: 'PROFILE_ADDED',
      hotelId: hotelId,
      staffPhone: newStaffPhone,
    },
    }));
    
    const response = await axios.post(
    'https://exp.host/--/api/v2/push/send',
    messages,
    {
    headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    },
    }
    );
    
    // console.log('✅ Push sent:', response.data);
    const ticketIds = response.data.data
      .filter(item => item.status === "ok")
      .map(item => item.id);

      if (ticketIds.length > 0) {
const receiptRes = await axios.post(
          "https://exp.host/--/api/v2/push/getReceipts",
          { ids: ticketIds }
        );

        const receipts = receiptRes.data.data;
        Object.values(receipts).forEach((receipt, index) => {
          if (
            receipt.status === "error" &&
            receipt.details?.error === "DeviceNotRegistered"
          ) {
            const dead = chunk[index];   // EXACT SAME TOKEN
            deadTokens.push(dead);
          }
        });
      }
    }
    // console.log('dead token',deadTokens)
    if (deadTokens.length > 0) {
   const deadResponse= await axios.post(
        `${BASE_URL}/hotel/deleteNotificationToken/${hotelId}`,
        {deadToken: deadTokens }
      );
      socket.emit('deleteNotificationToken', deadResponse.data)
      // console.log("🗑 DEAD TOKENS REMOVED:", deadTokens);
    }
    } catch (error) {
    console.log(
    '❌ Push error:',
    error.response?.data || error.message
    );
    }
};

return (
    <>
 <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={80} // adjust according to header height
    >
      <ScrollView
contentContainerStyle={{ flexGrow: 1, paddingBottom: 30 }}
keyboardShouldPersistTaps="handled"
>
    <View style={{marginTop:40}}>
    <View style={{ paddingHorizontal: 16 }}>
        <TextInput
          label="Staff Name"
          mode="outlined"
          onChangeText={(text) => setStaffName(text)}
          value={staffName}
        />
          {errors.staffName && <Text style={{ color: "red" }}>{errors.staffName}</Text>}
        </View>
        <View style={{ paddingHorizontal: 16,marginTop:12 }}>
        <TextInput
          label="Staff Mobile Number"
          mode="outlined"
          keyboardType="phone-pad"
          onChangeText={(text) => setStaffPhoneNumber(text)}
          value={staffPhoneNumber}
        />
          {errors.staffPhone && <Text style={{ color: "red" }}>{errors.staffPhone}</Text>}
        </View>
        <View style={{ paddingHorizontal: 16,marginTop:12 }}>
        <TextInput
          label="Staff Address"
          mode="outlined"
          onChangeText={(text) => setStaffAddress(text)}
          value={staffAddress}
        />
         {errors.staffAddress && <Text style={{ color: "red" }}>{errors.staffAddress}</Text>}
        </View>
        <View style={{ paddingHorizontal: 16,marginTop:12 }}>
        <TextInput
          label="Staff Email"
          mode="outlined"
          onChangeText={(text) => setStaffEmail(text)}
          value={staffEmail}
        />
         {errors.staffEmail && <Text style={{ color: "red" }}>{errors.staffEmail}</Text>}
        </View>
        <View
  style={{
    marginTop: 16,
    marginLeft: 17,
    marginRight: 17,
  }}
>
  <Dropdown
    label="Designation"
    options={staffPostList}
    value={staffPost}
    onSelect={(itemValue) => {
      setStaffPost(itemValue);
    }}
    mode="outlined"
  />
</View>
       
        {errors.staffPost && (
            <Text style={{ color: "red", marginLeft: 20 }}>{errors.staffPost}</Text>
          )}
        <View style={{ paddingHorizontal: 16, marginTop: 16 }}>
              <View style={{ flexDirection: 'row', gap: 20, alignItems: 'center' }}>
                <Image
                  source={staffImage ? { uri: staffImage } : avatar}
                  style={{ width: 60, height: 60, borderRadius: 30 }}
                />
                <Button
                 mode="outlined"
                 textColor='#0069D9'
                  style={{
                    height: 40,
                    borderRadius: 11,
                    justifyContent: 'center',
                    marginTop: 2,
                    borderColor:'#0069D9'
                  }}
                  onPress={uploadStaffImage}
                >
                  {staffImage ? "Change" : "Upload"}
                </Button>
              </View>
              {errors.staffImage && (
    <Text style={{ color: "red", marginTop: 8 }}>{errors.staffImage}</Text>
  )}
            </View>
      
<View style={{ width: '100%', overflow: 'hidden' }}>
<Button
  mode="contained"
  disabled={loading}
  style={{
    height: 50,
    borderRadius: 11,
    justifyContent: 'center',
    marginTop: 20,
    marginLeft: 12,
    fontSize: 16,
    marginRight: 20,
    backgroundColor: "#007BFF", // force color
    // opacity:loading ? 0.8 : 1, // disabled feel
  }}
  contentStyle={{ height: 50 }}
  onPress={addStaffHandler}
>
  {loading ? (
    <View style={{ flexDirection: "row", alignItems: "center",gap:4 }}>
<ActivityIndicator size="small" color="#ffffff" style={{marginLeft:-12}} />
      <Text style={{ color: "#ffffff",textAlign:'center',fontWeight:'600' }}>Adding...</Text>
    </View>
  ) : (
    "Add Staff"
  )}
</Button>

      </View>

    </View>
    </ScrollView>
    </KeyboardAvoidingView>

    </>
)
}
export default AddStaff

