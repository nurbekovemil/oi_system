import { useNavigate, useParams } from "react-router-dom";
import Companies from "./index";

// Старые адреса /dashboard/companies/add и /dashboard/companies/upd/:cid:
// открывают список с формой в выдвижной панели
const CompanyForm = () => {
  const { formType, cid } = useParams();
  const navigate = useNavigate();
  const drawer =
    formType === "upd" && cid
      ? { mode: "upd", companyId: Number(cid) }
      : { mode: "add" };

  return (
    <Companies
      drawer={drawer}
      onDrawerClose={() => navigate("/dashboard/companies", { replace: true })}
    />
  );
};

export default CompanyForm;
