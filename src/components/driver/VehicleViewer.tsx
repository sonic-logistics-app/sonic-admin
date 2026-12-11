"use client";

import { useState } from "react";
import Button from "@/components/shared/Button";
import FileThumb from "./FileThumb";

interface VehicleViewerProps {
  vehicle: {
    make?: string;
    model?: string;
    year?: string;
    color?: string;
    plate_number?: string;
    registration_document?: string;
    /** The photo of the vehicle the mover uploaded. (The mover app has no insurance upload.) */
    vehicle_photo?: string;
    verified: boolean;
    vehicle_type?: string;
    /** Public transport movers give their identity instead of a vehicle */
    nin?: string;
    nin_name?: string;
    bvn?: string;
  } | undefined;
  onVerify: () => void;
  onReject: () => void;
  status: "PENDING" | "VERIFIED" | "REJECTED";
}

export default function VehicleViewer({
  vehicle,
  onVerify,
  onReject,
  status,
}: VehicleViewerProps) {
  const [selectedImage, setSelectedImage] = useState<string | null>(null);

  if (!vehicle) {
    return (
      <div className="border border-[#E1E4EA] rounded-lg p-4">
        <h4 className="text-[13px] font-semibold text-[#111827] mb-2">Vehicle Information</h4>
        <p className="text-[11px] text-[#525866]">No vehicle information provided</p>
      </div>
    );
  }

  // A public transport mover has no vehicle of their own: the app asks for NIN, name on NIN and BVN instead,
  // and no photo or papers. Showing make, plate and empty upload slots made it look like data was missing.
  const isPublicTransport = vehicle.vehicle_type === "PUBLIC_TRANSPORT";
  // A bicycle has a photo and colour but no plate, year or registration papers
  const isBicycle = vehicle.vehicle_type === "BICYCLE";

  // Both slots always show for own vehicles, so a missing upload is visible instead of silently absent.
  // For public transport only uploads that exist are shown.
  const documents = [
    { label: "Registration certificate", url: vehicle.registration_document, optional: isBicycle },
    { label: isBicycle ? "Bicycle photo" : "Vehicle photo", url: vehicle.vehicle_photo, optional: false },
  ].filter((doc) => (!isPublicTransport && !doc.optional) || !!doc.url);

  const field = (label: string, value?: string, mono = false) => (
    <div>
      <label className="block text-[10px] font-medium text-[#525866] uppercase tracking-wider mb-1">{label}</label>
      <p className={`text-[12px] text-[#111827] ${mono ? "font-mono" : ""}`}>{value || "N/A"}</p>
    </div>
  );

  return (
    <>
      <div className="border border-[#E1E4EA] rounded-lg p-4">
        <div className="flex items-center justify-between mb-3">
          <h4 className="text-[13px] font-semibold text-[#111827]">
            {isPublicTransport ? "Public Transport (no own vehicle)" : isBicycle ? "Bicycle" : "Vehicle Information"}
          </h4>
          <span className={`text-[10px] px-2 py-1 rounded-full font-medium ${
            status === "VERIFIED" ? "bg-[#D1FAE5] text-[#059669]" :
            status === "REJECTED" ? "bg-[#FEE2E2] text-[#DC2626]" :
            "bg-[#FEF3C7] text-[#D97706]"
          }`}>
            {status}
          </span>
        </div>

        {/* Vehicle Details */}
        {isPublicTransport ? (
          <div className="grid grid-cols-2 gap-3 mb-4">
            {field("Name on NIN", vehicle.nin_name)}
            {field("NIN", vehicle.nin, true)}
            {field("BVN", vehicle.bvn, true)}
          </div>
        ) : isBicycle ? (
          <div className="grid grid-cols-2 gap-3 mb-4">
            {field("Brand", [vehicle.make, vehicle.model].filter(Boolean).join(" ") || undefined)}
            {field("Color", vehicle.color)}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 mb-4">
            {field("Make & Model", vehicle.make && vehicle.model ? `${vehicle.make} ${vehicle.model}` : undefined)}
            {field("Year", vehicle.year)}
            {field("Color", vehicle.color)}
            {field("Plate Number", vehicle.plate_number, true)}
          </div>
        )}

        {/* Vehicle Documents */}
        {documents.length > 0 && (
          <div className="space-y-3">
            <h5 className="text-[11px] font-semibold text-[#111827]">Documents</h5>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {documents.map((doc) => (
                <FileThumb key={`${doc.label}-${doc.url ?? "none"}`} url={doc.url} label={doc.label} alt={`Vehicle ${doc.label}`} onOpen={setSelectedImage} />
              ))}
            </div>
          </div>
        )}

        <div className="flex gap-2 pt-3 mt-3 border-t border-[#E1E4EA]">
          {status !== "VERIFIED" && (
            <Button variant="success" size="sm" onClick={onVerify} className="flex-1">
              <i className="pi pi-check mr-1" />
              Verify Vehicle
            </Button>
          )}
          {/* A verified vehicle can still be rejected later (wrong details found), which takes the mover offline */}
          {status !== "REJECTED" && (
            <Button variant="danger" size="sm" onClick={onReject} className="flex-1">
              <i className="pi pi-times mr-1" />
              {status === "VERIFIED" ? "Revoke Verification" : "Reject Vehicle"}
            </Button>
          )}
        </div>
      </div>

      {/* Image Modal */}
      {selectedImage && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80">
          <div className="relative max-w-4xl max-h-[90vh] w-full">
            <button
              onClick={() => setSelectedImage(null)}
              className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center text-white transition-colors z-10"
            >
              <i className="pi pi-times text-lg" />
            </button>
            <img
              src={selectedImage}
              alt="Vehicle Document"
              className="w-full h-full object-contain rounded-lg"
            />
          </div>
        </div>
      )}
    </>
  );
}