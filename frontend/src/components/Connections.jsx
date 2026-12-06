import { Users } from "lucide-react";
import { useEffect, useState } from "react";
import { BASE_URL } from "../utils/constants";
import axios from "axios";
import { useDispatch, useSelector } from "react-redux";
import { addconnections } from "../utils/connectionSlice";
import { Link } from "react-router-dom";

const Connections = () => {
  const dispatch = useDispatch();
  const userconnection = useSelector((store) => store.connections);

  const [loading, setLoading] = useState(true);

  const myconnections = async () => {
    try {
      const getconnections = await axios.get(BASE_URL + "/user/connections", {
        withCredentials: true,
      });

      dispatch(addconnections(getconnections?.data?.data || []));
    } catch (err) {
      console.log(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    myconnections();
  }, []);

  if (loading) {
    return (
      <div role="status" aria-label="Loading list" className="mx-auto grid w-full max-w-6xl gap-4 px-4 py-6">{[0, 1, 2].map(i => <div key={i} className="skeleton h-24 rounded-[14px]" />)}</div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 md:px-6 md:py-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div><h1>Connections</h1><p className="mt-1 text-muted">Message the developers in your network.</p></div>
        <Link to="/groups/new" className="btn btn-sm btn-primary">Create group</Link>
      </header>
      <div className="flex flex-col gap-4">
        {userconnection.length === 0 && (
          <div className="empty-state dot-grid"><Users /><h2>No connections yet</h2><p className="text-muted">New connections start in your feed.</p></div>
        )}

        {userconnection.map((connection) => (
          <div
            key={connection._id}
            className="panel grid grid-cols-[48px_minmax(0,1fr)] items-start gap-4 p-4 sm:grid-cols-[48px_minmax(0,1fr)_auto]"
          >
            <img
              src={connection.photoUrl}
              alt="profile"
              className={`size-12 rounded-full border object-cover ${connection.membershipType === "Gold" ? "border-[#D4AF37]" : connection.membershipType === "Silver" ? "border-[#9CA3AF]" : "border-line"}`}
            />
            <div className="flex-1">
              <h3 className="text-lg font-semibold">
                {connection.firstName} {connection.lastName}
              </h3>

              <p className="text-sm text-muted">
                {connection.age} yrs • {connection.gender}
              </p>

              {connection.skills?.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-2">
                  {connection.skills.map((skill, idx) => (
                    <span key={idx} className="skill-chip">
                      {skill}
                    </span>
                  ))}
                </div>
              )}

              {connection.about && (
                <p className="text-sm mt-2 text-muted line-clamp-1">
                  {connection.about}
                </p>
              )}
            </div>

            <Link className="btn btn-sm col-start-2 justify-self-start sm:col-start-auto" to={`/chat/${connection._id}`}>
              Message
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
};

export default Connections;
