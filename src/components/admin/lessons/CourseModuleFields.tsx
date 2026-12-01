"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/utils/supabase/client";
import { Field, FieldContent, FieldError, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export interface CourseOption {
  id: string;
  title: string;
}

export interface ModuleOption {
  id: string;
  name: string;
  course_id: string;
}

interface CourseModuleFieldsProps {
  selectedCourseId: string;
  selectedModuleId: string;
  onCourseChange: (courseId: string) => void;
  onModuleChange: (moduleId: string) => void;
  moduleError?: { message?: string };
  disabled?: boolean;
}

export function CourseModuleFields({
  selectedCourseId,
  selectedModuleId,
  onCourseChange,
  onModuleChange,
  moduleError,
  disabled = false,
}: CourseModuleFieldsProps) {
  const [courses, setCourses] = useState<CourseOption[]>([]);
  const [modules, setModules] = useState<ModuleOption[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const supabase = createClient();
    async function loadOptions() {
      try {
        const [{ data: coursesData }, { data: modulesData }] = await Promise.all([
          supabase.from("courses").select("id, title").order("created_at", { ascending: true }),
          supabase.from("modules").select("id, name, course_id").order("number", { ascending: true }),
        ]);

        if (coursesData) setCourses(coursesData);
        if (modulesData) setModules(modulesData);
      } catch (err) {
        console.error("Failed to load courses and modules:", err);
      } finally {
        setLoading(false);
      }
    }
    loadOptions();
  }, []);

  const courseModules = modules.filter((m) => m.course_id === selectedCourseId);
  const isDisabled = disabled || loading;

  return (
    <>
      <Field>
        <FieldLabel>Course</FieldLabel>
        <FieldContent>
          <Select
            value={selectedCourseId || "global"}
            onValueChange={(val) => {
              const nextCourse = val || "global";
              onCourseChange(nextCourse);
              onModuleChange("none");
            }}
            disabled={isDisabled}
          >
            <SelectTrigger>
              <SelectValue placeholder="-- Select Course --">
                {(val: string) => {
                  if (!val || val === "global") return "-- None (Global Lesson) --";
                  return (
                    courses.find((c) => c.id === val)?.title ||
                    (loading ? "Loading course..." : "-- Select Course --")
                  );
                }}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="global">-- None (Global Lesson) --</SelectItem>
              {courses.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FieldContent>
      </Field>

      {selectedCourseId && selectedCourseId !== "global" && (
        <Field>
          <FieldLabel htmlFor="module_id">Associated Module</FieldLabel>
          <FieldContent>
            <Select
              value={selectedModuleId || "none"}
              onValueChange={(val) => onModuleChange(val || "none")}
              disabled={isDisabled}
            >
              <SelectTrigger id="module_id">
                <SelectValue placeholder="-- Select Module --">
                  {(val: string) => {
                    if (!val || val === "none") return "-- None --";
                    return (
                      modules.find((m) => m.id === val)?.name ||
                      (loading ? "Loading module..." : "-- Select Module --")
                    );
                  }}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">-- None --</SelectItem>
                {courseModules.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FieldContent>
          <FieldError errors={[moduleError]} />
        </Field>
      )}
    </>
  );
}
