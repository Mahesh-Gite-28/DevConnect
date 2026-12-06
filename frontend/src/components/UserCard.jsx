import { Crown } from "lucide-react";
import axios from "axios";
import { BASE_URL } from "../utils/constants";
import { useDispatch } from "react-redux";
import { removeonefeed } from "../utils/feedSlice";
import { Link } from "react-router-dom";

const UserCard = ({ data, onAction }) => {
  const dispatch = useDispatch();

  if (!data) return null;

  const {
    firstName,
    lastName,
    photoUrl,
    about,
    skills = [],
    gender,
    age,
    _id,
    membershipType,
    matchScore,
    relationship,
  } = data;

  const handleRequest = async (status, _id) => {
    try {
      await axios.post(
        BASE_URL + "/request/send/" + status + "/" + _id,
        {},
        { withCredentials: true }
      );

      if (onAction) {
        onAction();
      } else {
        dispatch(removeonefeed(_id));
      }
    } catch (err) {
      console.log(err);
    }
  };

  // 🔥 Dynamic match color
  const getMatchColor = (score) => {
    if (score >= 70) return "bg-base-100 text-success";
    if (score >= 40) return "bg-base-100 text-warning";
    return "bg-base-100 text-error";
  };

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[400px]">
      <div
        className={`card panel relative w-full overflow-hidden
        ${
          membershipType === "Gold"
            ? "border-[#D4AF37]"
            : membershipType === "Silver"
            ? "border-[#9CA3AF]"
            : "border border-line"
        }`}
      >
        {/* 🏆 Membership Badge */}
        {membershipType === "Gold" && (
          <span className="premium-badge gold"><Crown size={13} /> Gold</span>
        )}

        {membershipType === "Silver" && (
          <span className="premium-badge silver"><Crown size={13} /> Silver</span>
        )}

        {/* 📸 Image Section */}
        <figure className="relative aspect-4/5 max-h-[360px]">
          <img
            src={photoUrl}
            alt="photo"
            className="w-full h-full object-cover"
          />

          {/* 🔥 Match Score Overlay */}
          {matchScore !== undefined && (
            <div
              className={`absolute top-3 left-3 ${getMatchColor(
                matchScore
              )} font-mono text-xs font-medium px-4 py-1 rounded-full shadow-xl z-20`}
            >
              {matchScore}% Match
            </div>
          )}
          <figcaption className="absolute inset-x-0 bottom-0 flex flex-wrap items-center gap-2 bg-linear-to-t from-base-200 via-base-200/80 to-transparent px-5 pb-4 pt-12 text-xl font-semibold">
            {firstName} {lastName}
            {age && <div className="font-mono text-sm">{age}</div>}
          </figcaption>
        </figure>

        {/* 📝 Body */}
        <div className="card-body gap-3 p-5">


          {gender && (
            <p className="text-sm capitalize text-muted">{gender}</p>
          )}

          {about && <p className="line-clamp-3 text-sm text-muted">{about}</p>}

          {skills.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-4">
              {skills.map((skill, index) => (
                <span key={index} className="skill-chip">
                  {skill}
                </span>
              ))}
            </div>
          )}

          {/* 🔘 Buttons */}
          <div className="card-actions justify-between pt-4">
            {(relationship === undefined || relationship === "none") && (
              <>
                <button
                  className="btn btn-outline btn-error flex-1"
                  onClick={() => handleRequest("ignored", _id)}
                >
                  Ignore
                </button>

                <button
                  className="btn btn-primary flex-1"
                  onClick={() => handleRequest("interested", _id)}
                >
                  Interested
                </button>
              </>
            )}

            {relationship === "connected" && (
              <Link to={`/chat/${_id}`}>
                <button className="btn btn-primary btn-sm">
                  Message
                </button>
              </Link>
            )}

            {relationship === "sent" && (
              <button className="btn btn-sm" disabled>
                Requested
              </button>
            )}

            {relationship === "received" && (
              <p className="text-sm text-muted">
                Sent you a request
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default UserCard;
