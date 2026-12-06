import { Users } from "lucide-react";
import axios from "axios";
import { BASE_URL } from "../utils/constants";
import { useDispatch, useSelector } from "react-redux";
import { addRequests, removeoneRequest } from "../utils/requestSlice";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";

const Request = () => {
  const dispatch = useDispatch();
  const requests = useSelector((store) => store.requests);

  const [loading, setLoading] = useState(true);

  const reviewRequest = async (status, _id) => {
    try {
      await axios.post(
        BASE_URL + "/request/review/" + status + "/" + _id,
        {},
        { withCredentials: true }
      );

      dispatch(removeoneRequest(_id));
    } catch (err) {
      toast.error("Something went wrong");
    }
  };

  const fetchRequests = async () => {
    try {
      const res = await axios.get(
        BASE_URL + "/user/requests/recieved",
        { withCredentials: true }
      );

      dispatch(addRequests(res?.data?.data || []));
    } catch (err) {
      console.log(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, []);


  if (loading) {
    return (
      <div role="status" aria-label="Loading list" className="mx-auto grid w-full max-w-6xl gap-4 px-4 py-6">{[0, 1, 2].map(i => <div key={i} className="skeleton h-24 rounded-[14px]" />)}</div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 md:px-6 md:py-8">
      <h1 className="mb-1">
        Connection Requests
      </h1>
      <p className="mb-6 text-muted">Review developers who want to connect.</p>

      <div className="flex flex-col gap-4 ">

        {requests.length === 0 && (
          <div className="empty-state dot-grid"><Users /><h2>No pending requests</h2><p className="text-muted">New connections start in your feed.</p></div>
        )}

        {requests.map((user) => (
          <div
            key={user._id}
            className="panel grid grid-cols-[48px_minmax(0,1fr)] items-start gap-4 p-4 sm:grid-cols-[48px_minmax(0,1fr)_auto]"
          >
            <img
              src={user.photoUrl}
              alt="profile"
              className={`size-12 rounded-full border object-cover ${user.membershipType === "Gold" ? "border-[#D4AF37]" : user.membershipType === "Silver" ? "border-[#9CA3AF]" : "border-line"}`}
            />

            <div className="flex-1">
              <h2 className="text-lg font-semibold">
                {user.firstName} {user.lastName}
              </h2>

              <p className="text-sm text-muted">
                {user.age} yrs • {user.gender}
              </p>

              {user.skills?.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-2">
                  {user.skills.map((skill, idx) => (
                    <span
                      key={idx}
                      className="skill-chip"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              )}

              {user.about && (
                <p className="line-clamp-1 text-sm mt-2 text-muted">
                  {user.about}
                </p>
              )}
            </div>

            <div className="col-start-2 flex gap-2 sm:col-start-auto">
              <button
                className="btn btn-primary btn-sm"
                onClick={() =>
                  reviewRequest("accept", user._id)
                }
              >
                Accept
              </button>
              <button
                className="btn btn-outline btn-error btn-sm"
                onClick={() =>
                  reviewRequest("reject", user._id)
                }
              >
                Reject
              </button>
            </div>
          </div>
        ))}

      </div>
    </div>
  );
};

export default Request;
