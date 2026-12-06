import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import axios from "axios";
import toast from "react-hot-toast";
import { BASE_URL } from "../utils/constants";
import { POST_TYPES } from "../utils/boardHelpers";

const TITLE_MAX = 80;
const DESCRIPTION_MAX = 1000;
const SKILLS_MAX = 10;
const SKILL_LENGTH_MAX = 30;
const SPOTS_MAX = 19;

export default function CreatePost() {
  const navigate = useNavigate();
  const location = useLocation();

  const [type, setType] = useState(POST_TYPES[0].value);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [skillsInput, setSkillsInput] = useState("");
  const [spots, setSpots] = useState("1");
  const [expiresInDays, setExpiresInDays] = useState("14");
  const [submitting, setSubmitting] = useState(false);

  const skills = [...new Set(
    skillsInput.split(",").map(skill => skill.trim().toLowerCase()).filter(Boolean)
  )];
  const spotsNumber = Number(spots);

  const errors = {};
  if (!title.trim()) errors.title = "Title is required";
  else if (title.trim().length > TITLE_MAX) errors.title = `Title must be ${TITLE_MAX} characters or less`;
  if (!description.trim()) errors.description = "Description is required";
  else if (description.trim().length > DESCRIPTION_MAX) errors.description = `Description must be ${DESCRIPTION_MAX} characters or less`;
  if (skills.length > SKILLS_MAX) errors.skills = `At most ${SKILLS_MAX} skills`;
  else if (skills.some(skill => skill.length > SKILL_LENGTH_MAX)) errors.skills = `Each skill must be ${SKILL_LENGTH_MAX} characters or less`;
  if (!Number.isInteger(spotsNumber) || spotsNumber < 1 || spotsNumber > SPOTS_MAX) errors.spots = `Spots must be between 1 and ${SPOTS_MAX}`;

  const canSubmit = Object.keys(errors).length === 0 && !submitting;

  function cancel() {
    if (submitting) return;
    if (location.key !== "default") navigate(-1);
    else navigate("/board");
  }

  async function submit(event) {
    event.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      await axios.post(`${BASE_URL}/post/create`, {
        type,
        title: title.trim(),
        description: description.trim(),
        skills,
        spots: spotsNumber,
        expiresInDays: Number(expiresInDays),
      }, { withCredentials: true });
      toast.success("Post created");
      navigate("/board");
    } catch (err) {
      const response = err.response?.data;
      toast.error((typeof response === "string" ? response : response?.message) || "Could not create post");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="page-enter px-4 py-6 md:px-6 md:py-8">
      <form onSubmit={submit} className="card panel mx-auto max-w-2xl gap-5 p-6">
        <h1 className="tracking-tight">Create post</h1>

        <label className="flex flex-col gap-2">
          Type
          <select className="select w-full" value={type} onChange={event => setType(event.target.value)} disabled={submitting}>
            {POST_TYPES.map(option => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-2">
          Title
          <input className="input w-full" value={title} maxLength={TITLE_MAX}
            onChange={event => setTitle(event.target.value)} disabled={submitting} required />
          {errors.title && <span className="text-sm text-error">{errors.title}</span>}
        </label>

        <label className="flex flex-col gap-2">
          Description
          <textarea className="textarea w-full" value={description} maxLength={DESCRIPTION_MAX} rows={5}
            onChange={event => setDescription(event.target.value)} disabled={submitting} required />
          <span className="text-right text-xs text-muted">{description.length}/{DESCRIPTION_MAX}</span>
          {errors.description && <span className="text-sm text-error">{errors.description}</span>}
        </label>

        <div className="flex flex-col gap-2">
          <label className="flex flex-col gap-2">
            Skills (comma separated)
            <input className="input w-full" value={skillsInput} placeholder="react, node, mongodb"
              onChange={event => setSkillsInput(event.target.value)} disabled={submitting} />
          </label>
          {skills.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {skills.map(skill => (
                <span key={skill} className="skill-chip">{skill}</span>
              ))}
            </div>
          )}
          {errors.skills && <span className="text-sm text-error">{errors.skills}</span>}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-2">
            Spots
            <input type="number" className="input w-full" value={spots} min={1} max={SPOTS_MAX}
              onChange={event => setSpots(event.target.value)} disabled={submitting} required />
            {errors.spots && <span className="text-sm text-error">{errors.spots}</span>}
          </label>
          <label className="flex flex-col gap-2">
            Expires in
            <select className="select w-full" value={expiresInDays}
              onChange={event => setExpiresInDays(event.target.value)} disabled={submitting}>
              <option value="7">7 days</option>
              <option value="14">14 days</option>
              <option value="30">30 days</option>
            </select>
          </label>
        </div>

        <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] flex justify-end gap-3 border-t border-line bg-base-100 py-3 md:static">
          <button type="button" className="btn btn-ghost" disabled={submitting} onClick={cancel}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={!canSubmit}>
            {submitting ? "Creating…" : "Create"}
          </button>
        </div>
      </form>
    </section>
  );
}
