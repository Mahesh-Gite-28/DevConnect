import { MotionConfig } from "framer-motion";
import { Routes, Route } from "react-router-dom";
import Layout from "./components/Layout";
import Login from "./components/Login";
import Feed from "./components/Feed";
import Profile from "./components/Profile";
import Connections from "./components/Connections";
import Groups from "./components/Groups";
import CreateGroup from "./components/CreateGroup";
import GroupChat from "./components/GroupChat";
import Request from "./components/Request";
import { Toaster } from "react-hot-toast";
import Error from "./components/Error";
import Home from "./components/Home";
import Memberships from "./components/Memberships";
import PaymentSuccess from "./components/PaymentSuccess";
import PaymentFailed from "./components/PaymentFailed";
import Chat from "./components/Chat";
import Search from "./components/Search";
import SmartMatches from "./components/SmartMatches";
import Board from "./components/Board";
import CreatePost from "./components/CreatePost";
import PostDetail from "./components/PostDetail";
import MyBoard from "./components/MyBoard";



function App() {
  return (
    <MotionConfig reducedMotion="user">
      <Toaster position="top-center" reverseOrder={false} toastOptions={{ style: { background: "#1A1A1F", color: "#EDEDEF", border: "1px solid #26262C", borderRadius: 12 } }} />

      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<Home />} />

          <Route path="login" element={<Login />} />
          <Route path="feed" element={<Feed />} />
          <Route path="profile" element={<Profile />} />
          <Route path="connections" element={<Connections />} />
          <Route path="groups" element={<Groups />} />
          <Route path="groups/new" element={<CreateGroup />} />
          <Route path="groups/:groupId" element={<GroupChat />} />
          <Route path="requests" element={<Request />} />
          <Route path="memberships" element={<Memberships />} />
          <Route path="payment-success" element={<PaymentSuccess />} />
          <Route path="payment-cancel" element={<PaymentFailed />} />
          <Route path="chat/:targetUserid" element={<Chat />} />
          <Route path="search" element={<Search />} />
          <Route path="smart-matches" element={<SmartMatches />} />
          <Route path="board" element={<Board />} />
          <Route path="board/new" element={<CreatePost />} />
          <Route path="board/my" element={<MyBoard />} />
          <Route path="board/:postId" element={<PostDetail />} />
          <Route path="error" element={<Error />} />

          <Route path="*" element={<Error />} />
        </Route>
      </Routes>
    </MotionConfig>
  );
}

export default App;
