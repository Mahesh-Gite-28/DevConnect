import { useState, useEffect } from "react";
import UserCard from "./UserCard";
import toast from "react-hot-toast";
import axios from "axios";
import { BASE_URL } from "../utils/constants";
import { useDispatch } from "react-redux";
import { addUser } from "../utils/userSlice";

const EditProfile = ({ user }) => {
  const dispatch = useDispatch();

  // 🔥 Local editable states
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [age, setAge] = useState("");
  const [about, setAbout] = useState("");
  const [gender, setGender] = useState("");
  const [skills, setSkills] = useState([]);
  const [skillInput, setSkillInput] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);

  // 🔥 Sync Redux user → Local state (single source of truth = Redux)
  useEffect(() => {
    if (user) {
      setFirstName(user.firstName || "");
      setLastName(user.lastName || "");
      setAge(user.age || "");
      setAbout(user.about || "");
      setGender(user.gender || "");
      setSkills(user.skills || []);
    }
  }, [user]);

  // 🔥 Prevent memory leak from preview URL
  useEffect(() => {
    return () => {
      if (selectedFile) {
        URL.revokeObjectURL(selectedFile);
      }
    };
  }, [selectedFile]);

  const addSkill = () => {
    const value = skillInput.trim();
    if (!value) return;
    if (skills.includes(value)) return;
    setSkills((prev) => [...prev, value]);
    setSkillInput("");
  };

  const removeSkill = (indexToRemove) => {
    setSkills((prev) =>
      prev.filter((_, index) => index !== indexToRemove)
    );
  };

  // 🔥 Save Profile Handler
  const handleProfileSave = async (e) => {
    e.preventDefault();

    try {
      const formData = new FormData();

      formData.append("firstName", firstName);
      formData.append("lastName", lastName);
      formData.append("age", age);
      formData.append("gender", gender);
      formData.append("about", about);
      formData.append("skills", JSON.stringify(skills));

      if (selectedFile) {
        formData.append("profilePic", selectedFile);
      }

      const res = await axios.patch(
        `${BASE_URL}/profile/edit`,
        formData,
        { withCredentials: true }
      );

      dispatch(addUser(res?.data?.data));
      toast.success(res?.data?.message || "Profile updated");

      setSelectedFile(null);

    } catch (err) {
      console.log(err);
      toast.error("Something went wrong");
    }
  };

  // 🔥 Live Preview
  const previewUrl = selectedFile
    ? URL.createObjectURL(selectedFile)
    : user?.photoUrl;

  return (
    <div className="px-4 py-6 md:px-6 md:py-8">
      <div className="max-w-6xl mx-auto grid items-start gap-6 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">

        {/* LEFT FORM */}
        <form
          onSubmit={handleProfileSave}
          className="card panel min-w-0 p-5 md:p-6 space-y-5"
        >
          <h2 className="text-2xl font-semibold text-base-content">
            Edit Profile
          </h2>
          <p className="text-sm text-muted">Your changes appear in the live preview.</p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="edit-first-name" className="label text-sm text-muted">
                First Name
              </label>
              <input id="edit-first-name"
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="input input-bordered w-full"
              />
            </div>

            <div>
              <label htmlFor="edit-last-name" className="label text-sm text-muted">
                Last Name
              </label>
              <input id="edit-last-name"
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="input input-bordered w-full"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="edit-age" className="label text-sm text-muted">
                Age
              </label>
              <input id="edit-age"
                type="number"
                min={12}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="input input-bordered w-full"
              />
            </div>

            <div>
              <label htmlFor="edit-gender" className="label text-sm text-muted">
                Gender
              </label>
              <select id="edit-gender"
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="select select-bordered w-full"
              >
                <option value="">Select gender</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="others">Others</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="edit-profile-photo" className="label text-sm text-muted">
              Profile Photo
            </label>
            <input id="edit-profile-photo"
              type="file"
              accept="image/*"
              onChange={(e) =>
                setSelectedFile(e.target.files[0])
              }
              className="file-input file-input-bordered w-full"
            />
          </div>

          <div>
            <label htmlFor="edit-about" className="label text-sm text-muted">
              About
            </label>
            <textarea id="edit-about"
              rows="3"
              value={about}
              onChange={(e) => setAbout(e.target.value)}
              className="textarea textarea-bordered w-full resize-none"
            />
          </div>

          <div>
            <label htmlFor="edit-skills" className="label text-sm text-muted">
              Skills
            </label>

            <div className="flex gap-2">
              <input id="edit-skills"
                type="text"
                value={skillInput}
                onChange={(e) => setSkillInput(e.target.value)}
                className="input input-bordered w-full"
                placeholder="Add a skill"
              />
              <button
                type="button"
                onClick={addSkill}
                className="btn btn-primary"
              >
                Add
              </button>
            </div>

            <div className="flex flex-wrap gap-2 mt-3">
              {skills.map((skill, index) => (
                <span
                  key={index}
                  className="skill-chip flex items-center gap-2"
                >
                  {skill}
                  <button
                    type="button"
                    aria-label={`Remove ${skill}`}
                    onClick={() => removeSkill(index)}
                    className="text-error font-bold"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          </div>

          <div className="flex justify-end pt-4">
            <button type="submit" className="btn btn-primary">
              Save Profile
            </button>
          </div>
        </form>

        {/* RIGHT SIDE PREVIEW */}
        <div className="min-w-0 md:sticky md:top-20">
          <UserCard
            data={{
              firstName,
              lastName,
              age,
              about,
              photoUrl: previewUrl,
              gender,
              skills,
              membershipType: user?.membershipType,
            }}
          />
        </div>

      </div>
    </div>
  );
};

export default EditProfile;
