import type { ReactNode } from "react";
import { cn } from "../lib/cn.ts";
import { Table, TableBody, TableCell, TableContainer, TableHead, TableHeader, TableRow } from "./Table.tsx";

export type DataTableColumn<Row> = {
  /** The column name shown in the header and repeated above narrow-screen values. */
  label: string;
  /** Renders the row's value for this column. */
  value: (row: Row) => ReactNode;
  /** Makes this column the row's primary heading. */
  header?: boolean;
  /** Lets values use the full width of a narrow-screen card. */
  span?: boolean;
  /** Extra utilities for this column's cells. */
  className?: string;
  /** Hides the column when no row has a value for it. */
  optional?: boolean;
};

export type DataTableProps<Row> = {
  /** The records shown as rows. */
  rows: readonly Row[];
  /** The columns shown for every row. */
  columns: readonly DataTableColumn<Row>[];
  /** A stable, unique key for one row. */
  rowKey: (row: Row) => string;
  /** The accessible name of the scrollable table region when no heading uses `labelledBy`. */
  ariaLabel?: string;
  /** The id of the heading that names the scrollable table region. */
  labelledBy?: string;
  /** Extra utilities for the region around the table. */
  className?: string;
};

/** Operational records as a dense desktop table that becomes labelled cards on narrow screens. */
export function DataTable<Row>({ rows, columns, rowKey, ariaLabel, labelledBy, className }: DataTableProps<Row>) {
  const visibleColumns = columns.filter((column) => !column.optional || rows.some((row) => {
    const content = column.value(row);
    return content !== null && content !== undefined && content !== false && content !== "";
  }));
  return (
    <TableContainer className={cn("border-0 bg-transparent", className)} aria-labelledby={labelledBy} aria-label={ariaLabel}>
      <Table responsive className="text-left">
        <TableHeader>
          <TableRow>
            {visibleColumns.map((column) => (
              <TableHead key={column.label} className="px-3 py-2.5 whitespace-nowrap text-micro font-medium uppercase tracking-micro">
                {column.label}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={rowKey(row)}>
              {visibleColumns.map((column) => {
                const content = column.value(row);
                const classes = cn("px-3 py-2.5 align-middle whitespace-nowrap max-md:whitespace-normal max-md:wrap-anywhere", column.header && "font-medium", column.className);
                if (column.header) {
                  return (
                    <TableHead scope="row" key={column.label} className={classes}>
                      {content}
                    </TableHead>
                  );
                }
                return <TableCell key={column.label} label={column.label} wide={column.span} className={classes}>{content}</TableCell>;
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
