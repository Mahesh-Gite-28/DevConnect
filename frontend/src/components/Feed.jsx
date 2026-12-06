import { Link } from "react-router-dom";
import { Layers } from "lucide-react";
import axios from "axios";
import { BASE_URL } from "../utils/constants";
import { useDispatch, useSelector } from "react-redux";
import { useEffect, useState } from "react";
import { addfeed } from "../utils/feedSlice";
import UserCard from "./UserCard";

const Feed = () => {
  const dispatch = useDispatch();
  const feed = useSelector((store) => store.feed);
  const [loading, setLoading] = useState(false);

  const getfeed = async () => {
    try {
      setLoading(true);

      const userfeed = await axios.get(
        BASE_URL + "/feed",
        { withCredentials: true }
      );

      dispatch(addfeed(userfeed?.data));
      
    } catch (err) {
      console.log(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    getfeed();   
  }, []);

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-[432px] px-4 py-6">
        <div role="status" aria-label="Loading profile" className="panel space-y-4 overflow-hidden pb-5"><div className="skeleton h-[360px]" /><div className="skeleton mx-5 h-5 w-2/3" /><div className="skeleton mx-5 h-12" /></div>
      </div>
    );
  }

  if (!feed || feed.length === 0) {
    return (
      <div className="mx-auto w-full max-w-[432px] px-4 py-6 dot-grid empty-state">
        <Layers />
        <h2>You’re all caught up</h2>
        <p className="text-muted">Find developers who share your skills.</p>
        <Link className="btn btn-primary" to="/smart-matches">Explore smart matches</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[432px] px-4 py-6 md:py-8">
      <header className="mb-5"><h1>Feed</h1><p className="mt-1 text-muted">Discover your next collaborator.</p></header>
      <div key={feed[0]?._id} className="page-enter shadow-[0_0_60px_rgba(139,108,255,.08)]"><UserCard data={feed[0]} /></div>
    </div>
  );
};

export default Feed;
