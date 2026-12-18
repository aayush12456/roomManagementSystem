import MyProfile from "../../components/myProfile/myProfile"
import { BottomNavigation} from "react-native-paper"
import { View,Dimensions } from "react-native"
import { useState,useMemo,useEffect } from "react"
import Hierarchy from "../../components/Hierarchy/hierarchy"
import AddStaff from "../../components/addStaff/addStaff"
import AllStaff from "../../components/allStaff/allStaff"
import AddOwner from "../../components/addOwner/addOwner"
import axios from "axios";
import { useDispatch,useSelector } from "react-redux"
import { getPaymentActiveAsync } from "../../Redux/Slice/getPaymentActiveSlice/getPaymentActiveSlice"
import { BASE_URL } from "../../Redux/axios/config";
const ProfilePage=({profile,allStaffOwner,hotelIds,notifyTokenArray,planStatus,hotelName,route,accessToken,refreshToken})=>{
  // console.log('staff profile',allStaffOwner)
  // console.log('id is',hotelIds)
  const dispatch=useDispatch()
    // console.log('pofile page',profile)
    // const allStaffArray = allStaffOwner?.staff ? Object.values(allStaffOwner.staff) : [];
    // // console.log('staff array',allStaffArray)
    // const allOwnerArray=[allStaffOwner.owner1,allStaffOwner.owner2,allStaffOwner.owner3,allStaffOwner.owner4]

    const [staffOwnerData, setStaffOwnerData] = useState(allStaffOwner || {});

useEffect(() => {
  setStaffOwnerData(allStaffOwner || {});
}, [allStaffOwner]);

const allStaffArray = staffOwnerData?.staff
  ? Object.values(staffOwnerData.staff)
  : [];

const allOwnerArray = [
  staffOwnerData?.owner1,
  staffOwnerData?.owner2,
  staffOwnerData?.owner3,
  staffOwnerData?.owner4,
];
    // console.log('owner array',allOwnerArray)
    const screenHeight = Dimensions.get("window").height;
    // console.log('screen height',screenHeight)
    const isSmallScreen = screenHeight <= 640;

    const [index, setIndex] = useState(0);

    // Notification click par All Staff tab open karna
useEffect(() => {
  if (route?.params?.openTab === "allStaff") {
    const tabIndex = routes.findIndex(
      (item) => item.key === "allStaff"
    );

    if (tabIndex !== -1) {
      setIndex(tabIndex);
    }
  }
}, [route?.params?.openTab, routes]);

// Notification click par latest staff list fetch karna
useEffect(() => {
  const fetchLatestStaff = async () => {
    if (
      route?.params?.openTab !== "allStaff" ||
      !route?.params?.refreshToken ||
      !hotelIds
    ) {
      return;
    }

    try {
      const response = await axios.get(
        `${BASE_URL}/hotel/getStaffPlusOwner/${hotelIds}`
      );

      setStaffOwnerData(response?.data || {});
    } catch (error) {
      console.log(
        "Latest staff fetch error:",
        error?.response?.data || error.message
      );
    }
  };

  fetchLatestStaff();
}, [route?.params?.refreshToken, hotelIds]);
   
    const routes = useMemo(() => {

      // Owner (no post)
      if (!profile?.post) {
        return [
          { key: "myProfile", title: "My Profile", focusedIcon: "account-circle" },
          { key: "hierarchy", title: "Hierarchy", focusedIcon: "family-tree" },
          { key: "allStaff", title: "All Staff", focusedIcon: "account-group" },
          { key: "addStaff", title: "Add Staff", focusedIcon: "account-plus" },
          { key: "addOwner", title: "Add Owner", focusedIcon: "account-tie" },
        ];
      }
    
      // Hotel Supervisor
      if (profile?.post === "Hotel Supervisor") {
        return [
          { key: "myProfile", title: "My Profile", focusedIcon: "account-circle" },
          { key: "hierarchy", title: "Hierarchy", focusedIcon: "family-tree" },
          { key: "allStaff", title: "All Staff", focusedIcon: "account-group" },
          { key: "addStaff", title: "Add Staff", focusedIcon: "account-plus" },
        ];
      }
    
      // Other Staff
      return [
        { key: "myProfile", title: "My Profile", focusedIcon: "account-circle" },
        { key: "hierarchy", title: "Hierarchy", focusedIcon: "family-tree" },
      ];
    
    }, [profile?.post]);

    useEffect(()=>{
      if(hotelIds){
      dispatch(getPaymentActiveAsync(hotelIds))
      }
          },[hotelIds])

const paymentActiveSelector=useSelector((state)=>state.getPaymentActive.getPaymentActiveObj)
// console.log('pay active in funal',paymentActiveSelector)

    const renderScene = ({ route }) => {
      switch (route.key) {
        case "myProfile":
          return <MyProfile profiles={profile} />;
        case "hierarchy":
          return <Hierarchy allStaff={allStaffArray} allOwner={allOwnerArray} />;
        case "allStaff":
          return <AllStaff allStaff={allStaffArray} hotelsId={hotelIds} profile={profile}notifyTokenArray={notifyTokenArray}
          planStatus={planStatus} paymentActiveSelector={paymentActiveSelector} hotelName={hotelName}/>;
        case "addStaff":
          return <AddStaff profile={profile}notifyTokenArray={notifyTokenArray}hotelId={hotelIds} planStatus={planStatus}
          paymentActiveSelector={paymentActiveSelector} hotelName={hotelName} accessToken={accessToken} refreshToken={refreshToken}/>;
        case "addOwner":
          return <AddOwner  hotelsId={hotelIds}  profile={profile}notifyTokenArray={notifyTokenArray} 
          planStatus={planStatus} paymentActiveSelector={paymentActiveSelector} hotelName={hotelName} />;
        default:
          return null;
      }
    };
return (
    <>
    {/* <MyProfile profiles={profile}/> */}
    <View style={{ flex: 1 }}>
      <BottomNavigation
        navigationState={{ index, routes }}
        onIndexChange={setIndex}
        renderScene={renderScene}
      />
    </View>
    </>
)
}
export default ProfilePage