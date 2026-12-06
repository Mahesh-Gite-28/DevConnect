// import { Outlet } from "react-router-dom"
import { Outlet, useLocation } from "react-router-dom";
import BottomTabBar from "./BottomTabBar";
import Navbar from "./Navbar";
import Footer from "./Footer";
import axios from "axios";
import { useEffect } from "react";
import { BASE_URL } from "../utils/constants";
import { useDispatch } from "react-redux";
import { addUser } from "../utils/userSlice";
import { useSelector } from "react-redux";

const Layout = () => {
  const dispatch = useDispatch();
  
  const userdata=useSelector((store)=>store.user);

  const fetchuser = async () => {
    try {
      const user = await axios.get(BASE_URL + "/profile/view", {
        withCredentials: true,
      });

      dispatch(addUser(user.data));
    } 
    catch (err) {
      console.log(err)
    }
  };

  useEffect(() => {

    if(!userdata)//if data of loggedInUser not present in the reduxstore then call only
    {
      fetchuser();//api calling everytime if not used condition
    } 
    
  }, []);

  const { pathname } = useLocation();
  const path = pathname.replace(/\/+$/, "");
  const isChat = path.startsWith("/chat/") || (/^\/groups\/[^/]+$/.test(path) && path !== "/groups/new");
  const showTabs = userdata && !isChat && path !== "/login";

  return (
    <div className={`min-h-dvh bg-base-200 ${showTabs && pathname === "/" ? "pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0" : ""}`}>
      <Navbar />
      <main className={`pt-14 ${showTabs && pathname !== "/" ? "pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0" : ""}`}>
        <Outlet />
      </main>
      {pathname === "/" && <Footer />}
      {showTabs && <BottomTabBar />}
    </div>
  );
};

export default Layout;

