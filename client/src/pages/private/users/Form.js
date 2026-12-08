import { useNavigate, useParams } from "react-router-dom";
import Users from "./index";

// Старые адреса /dashboard/users/add[/:companyId] и /dashboard/users/upd/:id:
// открывают список с формой в выдвижной панели
const UserForm = () => {
  const { formType, id } = useParams();
  const navigate = useNavigate();
  const drawer =
    formType === "upd"
      ? { mode: "upd", userId: Number(id) }
      : { mode: "add", companyId: id ? Number(id) : undefined };

  return (
    <Users
      drawer={drawer}
      onDrawerClose={() => navigate("/dashboard/users", { replace: true })}
    />
  );
};

export default UserForm;
