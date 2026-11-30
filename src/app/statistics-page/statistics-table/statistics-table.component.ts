import {
  AsyncPipe,
  NgFor,
  NgIf,
} from '@angular/common';
import {
  Component,
  Input,
  OnDestroy,
  OnInit,
} from '@angular/core';
import {
  TranslateModule,
  TranslateService,
} from '@ngx-translate/core';
import {
  Observable,
  of,
} from 'rxjs';
import {
  map,
  startWith,
  switchMap,
} from 'rxjs/operators';

import { DSONameService } from '../../core/breadcrumbs/dso-name.service';
import { DSpaceObjectDataService } from '../../core/data/dspace-object-data.service';
import { RemoteData } from '../../core/data/remote-data';
import { PaginationService } from '../../core/pagination/pagination.service';
import {
  getFinishedRemoteData,
  getRemoteDataPayload,
} from '../../core/shared/operators';
import {
  Point,
  UsageReport,
} from '../../core/statistics/models/usage-report.model';
import { UsageReportDataService } from '../../core/statistics/usage-report-data.service';
import {
  hasValue,
  isEmpty,
} from '../../shared/empty.util';
import { ThemedLoadingComponent } from '../../shared/loading/themed-loading.component';
import { PaginationComponent } from '../../shared/pagination/pagination.component';
import { PaginationComponentOptions } from '../../shared/pagination/pagination-component-options.model';

/**
 * The points of one page of a statistics table, or the state of retrieving that page from the server.
 */
interface PointsPage {
  points: Point[];
  loading: boolean;
  failed: boolean;
}

/**
 * Component representing a statistics table for a given usage report.
 */
@Component({
  selector: 'ds-statistics-table',
  templateUrl: './statistics-table.component.html',
  styleUrls: ['./statistics-table.component.scss'],
  standalone: true,
  imports: [NgIf, NgFor, AsyncPipe, TranslateModule, PaginationComponent, ThemedLoadingComponent],
})
export class StatisticsTableComponent implements OnInit, OnDestroy {

  /**
   * The usage report to display a statistics table for
   */
  @Input()
  report: UsageReport;

  /**
   * The number of points (e.g. datasets, countries, cities) to show per page.
   */
  @Input()
  pageSize = 10;

  /**
   * Boolean indicating whether the usage report has data
   */
  hasData: boolean;

  /**
   * The table headers
   */
  headers: string[];

  /**
   * Configuration for the {@link PaginationComponent} (ds-pagination) used to page through the points.
   */
  paginationOptions: PaginationComponentOptions;

  /**
   * The points to render for the currently selected page, or whether that page failed to load.
   */
  currentPage$: Observable<PointsPage>;

  /**
   * The total number of points across all pages.
   */
  totalPoints: number;

  constructor(
    protected dsoService: DSpaceObjectDataService,
    protected nameService: DSONameService,
    protected paginationService: PaginationService,
    protected usageReportService: UsageReportDataService,
    private translateService: TranslateService,
  ) {

  }

  ngOnInit() {
    this.hasData = this.report.points.length > 0;
    if (this.hasData) {
      this.headers = Object.keys(this.report.points[0].values);
    }
    this.totalPoints = this.isPagedByServer() ? this.report.pointsPage.totalElements : this.report.points.length;

    this.paginationOptions = Object.assign(new PaginationComponentOptions(), {
      // Unique per report AND scope so multiple tables paginate independently and a report doesn't pick up
      // another scope's page from the URL. report.id is `<dso-uuid>_<reportType>`, e.g. `<uuid>_TotalVisits`.
      id: `stats-${this.report.id}`,
      // pageSize is the default; users can change it via the ds-pagination "results per page" selector.
      pageSize: this.pageSize,
      pageSizeOptions: [10, 20, 40, 60, 80, 100],
      currentPage: 1,
    });

    this.currentPage$ = this.paginationService.getCurrentPagination(this.paginationOptions.id, this.paginationOptions).pipe(
      switchMap((pagination) => this.isPagedByServer()
        ? this.getServerPage(pagination.currentPage, pagination.pageSize)
        : of(this.getClientPage(pagination.currentPage, pagination.pageSize))),
    );
  }

  /**
   * Whether the server returns the points of the report one page at a time.
   */
  private isPagedByServer(): boolean {
    return hasValue(this.report.pointsPage);
  }

  private getClientPage(currentPage: number, pageSize: number): PointsPage {
    const start = (currentPage - 1) * pageSize;
    return { points: this.report.points.slice(start, start + pageSize), loading: false, failed: false };
  }

  /**
   * Get a page of points from the server. The report already holds its first page, so only other pages and page
   * sizes are requested.
   */
  private getServerPage(currentPage: number, pageSize: number): Observable<PointsPage> {
    const pointsPage = this.report.pointsPage;
    if (currentPage === pointsPage.currentPage + 1 && pageSize === pointsPage.elementsPerPage) {
      return of({ points: this.report.points, loading: false, failed: false });
    }
    return this.usageReportService.getStatisticPage(this.report, currentPage, pageSize).pipe(
      map((rd: RemoteData<UsageReport>) => rd.hasSucceeded
        ? { points: rd.payload.points, loading: false, failed: false }
        : { points: [], loading: false, failed: true }),
      startWith({ points: [], loading: true, failed: false }),
    );
  }

  ngOnDestroy() {
    // Stage this table's stats-* params for removal. Plain navigations drop query params anyway, but
    // 'merge' navigations (e.g. the navbar search form) carry them along; PaginationService applies the
    // staged nulls on its next updateRoute, scrubbing them from the URL. Deliberately NOT navigating from
    // here: several tables are destroyed at once and an eager update would race the in-flight navigation.
    // Same idiom as the other paginated components. Guarded in case the component is destroyed before
    // ngOnInit ran.
    if (this.paginationOptions) {
      this.paginationService.clearPagination(this.paginationOptions.id);
    }
  }

  /**
   * Get the row label to display for a statistics point.
   * @param point the statistics point to get the label for
   */
  getLabel(point: Point): Observable<string> {
    switch (this.report.reportType) {
      case 'TotalVisits':
        return this.dsoService.findById(point.id).pipe(
          getFinishedRemoteData(),
          getRemoteDataPayload(),
          map((item) => !isEmpty(item) ?  this.nameService.getName(item) : this.translateService.instant('statistics.table.no-name')),
        );
      case 'TopCities':
      case 'topCountries':
      default:
        return of(point.label);
    }
  }
}
