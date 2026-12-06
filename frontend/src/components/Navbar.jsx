import { Link, useNavigate } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import axios from "axios";
import { BASE_URL } from "../utils/constants";
import { removeUser } from "../utils/userSlice";
import { removefeed } from "../utils/feedSlice";
import { removeconnections } from "../utils/connectionSlice";
import { removeRequests } from "../utils/requestSlice";
import toast from "react-hot-toast";
import { useEffect, useState } from "react";

import {
  Home,
  User,
  Users,
  MessagesSquare,
  Inbox,
  LogOut,
  Crown,
  Search,
  Sparkles,
  ClipboardList,
} from "lucide-react";

const Navbar = () => {
  const [searchText, setSearchText] = useState("");
  const user = useSelector((store) => store.user);
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const [mobileSearch, setMobileSearch] = useState(false);
  const [scrolled, setScrolled] = useState(() => window.scrollY > 8);
  useEffect(() => {
    const updateBorder = () => setScrolled(window.scrollY > 8);
    window.addEventListener("scroll", updateBorder, { passive: true });
    return () => window.removeEventListener("scroll", updateBorder);
  }, []);

  const handleLogout = async () => {
    try {
      await axios.post(BASE_URL + "/logout", {}, { withCredentials: true });
      dispatch(removeUser());
      dispatch(removefeed());
      dispatch(removeconnections());
      dispatch(removeRequests());
      toast.success("Logged out successfully");
      navigate("/login");
    } catch (err) {
      console.error("Logout error:", err);
      toast.error("Logout failed");
    }
  };

  const handleSearch = (e) => {
    e.preventDefault();
    if (!searchText.trim()) return;
    navigate(`/search?query=${searchText}`);
    setSearchText("");
  };

  return (
    <div className={`navbar fixed inset-x-0 top-0 z-[1000] h-14 min-h-0 border-b bg-[#0A0A0B]/70 px-4 backdrop-blur-xl md:px-6 ${scrolled ? "border-line" : "border-transparent"}`}>
      {/* Left Logo */}
      <div className="flex-1">
        <Link
          className="flex items-center gap-3 w-fit"
          to={user ? "/feed" : "/login"}
        >
          <div className="avatar">
            <div className="w-7 rounded-full">
              <img src="/DevLogo.png" alt="DevConnect" />
            </div>
          </div>

          <h2 className="text-xl font-semibold tracking-tight">
            Dev<span className="text-accent">Connect</span>
          </h2>
        </Link>
      </div>

      {/* Right Side */}
      {user ? (
        <div className="flex items-center gap-4">
          <button aria-label="Toggle user search" aria-expanded={mobileSearch} onClick={() => setMobileSearch(!mobileSearch)} className="btn btn-circle btn-ghost md:hidden"><Search size={19} /></button>
          <Link to="/requests" aria-label="Requests" className="btn btn-circle btn-ghost hidden md:flex"><Inbox size={18} /></Link>
          <Link to="/smart-matches" aria-label="Smart matches" className="btn btn-circle btn-ghost hidden md:flex"><Sparkles size={18} /></Link>
          <form
            onSubmit={handleSearch}
            className={`absolute inset-x-4 top-14 items-center rounded-lg border border-line bg-base-100 px-3 md:inset-x-auto md:left-1/2 md:top-[5px] md:flex md:w-80 md:-translate-x-1/2 ${mobileSearch ? "flex" : "hidden"}`}
          >
            <Search size={16} className="mr-2 hidden text-muted md:block" />
            <input
              aria-label="Search users by name"
              enterKeyHint="search"
              type="text"
              placeholder="Search users by name"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              className="h-11 min-w-0 flex-1 bg-transparent text-sm placeholder:text-muted"
            />
            <button type="submit" aria-label="Submit user search" className="btn btn-circle btn-ghost md:hidden"><Search size={18} /></button>
          </form>

          <div className="dropdown dropdown-end">
            <div className="flex items-center gap-3">
              {/* Membership badge */}
              {user.membershipType === "Gold" && (
                <Crown
                  size={16}
                  className="text-[#D4AF37]"
                />
              )}

              {user.membershipType === "Silver" && (
                <Crown
                  size={16}
                  className="text-[#E5E7EB]"
                />
              )}

              {/* Avatar */}
              <div
                tabIndex={0}
                role="button"
                aria-label="Open account menu"
                className="btn btn-ghost btn-circle avatar"
              >
                <div
                  className={`w-10 rounded-full ring ring-offset-base-200 ring-offset-2 ${
                    user.membershipType === "Gold"
                      ? "ring-[#D4AF37]"
                      : user.membershipType === "Silver"
                        ? "ring-[#E5E7EB]"
                        : "ring-line"
                  }`}
                >
                  <img alt="profile" src={user.photoUrl} />
                </div>
              </div>
            </div>

            {/* Dropdown */}
            <ul className="menu menu-sm dropdown-content mt-3 w-52 rounded-xl bg-base-300 p-2 shadow-xl border border-line">
              <li>
                <Link
                  to="/feed"
                  className="hover:bg-base-100 hover:text-accent"
                >
                  <Home size={16} className="mr-2" />
                  Feed
                </Link>
              </li>

              <li>
                <Link
                  to="/profile"
                  className="hover:bg-base-100 hover:text-accent"
                >
                  <User size={16} className="mr-2" />
                  Profile
                </Link>
              </li>

              <li>
                <Link
                  to="/connections"
                  className="hover:bg-base-100 hover:text-accent"
                >
                  <Users size={16} className="mr-2" />
                  Connections
                </Link>
              </li>

              <li>
                <Link
                  to="/groups"
                  className="hover:bg-base-100 hover:text-accent"
                >
                  <MessagesSquare size={16} className="mr-2" />
                  Groups
                </Link>
              </li>

              <li>
                <Link
                  to="/board"
                  className="hover:bg-base-100 hover:text-accent"
                >
                  <ClipboardList size={16} className="mr-2" />
                  Board
                </Link>
              </li>

              <li>
                <Link
                  to="/requests"
                  className="hover:bg-base-100 hover:text-accent"
                >
                  <Inbox size={16} className="mr-2" />
                  Requests
                </Link>
              </li>

              <li>
                <Link
                  to="/smart-matches"
                  className="hover:bg-base-100 hover:text-accent"
                >
                  <Sparkles size={16} className="mr-2" />
                  Smart Matches
                </Link>
              </li>

              <li>
                <Link
                  to="/memberships"
                  className="hover:bg-base-100 hover:text-accent"
                >
                  <Crown size={16} className="mr-2" />
                  Memberships
                </Link>
              </li>

              <li>
                <button
                  className="text-error hover:bg-error/10"
                  onClick={handleLogout}
                >
                  <LogOut size={16} className="mr-2" />
                  Logout
                </button>
              </li>
            </ul>
          </div>
        </div>
      ) : <Link to="/login" className="btn btn-primary">Login</Link>}
    </div>
  );
};

export default Navbar;
