import React from 'react';

/**
 * TestRecommendationCard Component
 * Displays individual test recommendations in a professional card format
 * Matches the screenshot design with badges, ratings, pricing, and preparation info
 */

interface Test {
  id: string;
  test_name: string;
  category: string;
  price_inr: number;
  explanation: string;
  relevance_score: number;
  confidence?: number;
  rank?: number;
  match_details?: string[];
  normal_range?: string;
  preparation_instructions?: string;
  time_to_result_hours?: number;
  fasting_required?: boolean;
  sample_type?: string;
  booking_link: string;
  description?: string;
}

interface TestRecommendationCardProps {
  test: Test;
  onBook: (testId: string) => void;
  isLoading?: boolean;
  index?: number;
}

export const TestRecommendationCard: React.FC<TestRecommendationCardProps> = ({
  test,
  onBook,
  isLoading = false,
  index = 0,
}) => {
  const relevancePercentage = Math.round((test.relevance_score || 0.85) * 100);
  
  // Determine badge type based on index and relevance
  const isHighlyRecommended = index === 0 || relevancePercentage >= 85;
  const badgeColor = isHighlyRecommended 
    ? 'bg-emerald-100 text-emerald-700 border border-emerald-300' 
    : 'bg-orange-100 text-orange-700 border border-orange-300';
  const badgeLabel = isHighlyRecommended ? 'Highly Recommended' : 'Additional Recommendation';
  const badgeIcon = isHighlyRecommended ? '✓' : 'ℹ️';

  return (
    <div 
      className="bg-white rounded-2xl border-2 border-gray-100 shadow-lg hover:shadow-xl transition-all duration-300 overflow-hidden hover:border-teal-300"
      style={{ animationDelay: `${index * 100}ms` }}
    >
      {/* Top Badge Section */}
      <div className="px-4 pt-4 pb-2">
        <span className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold ${badgeColor}`}>
          <span>{badgeIcon}</span>
          <span>{badgeLabel}</span>
        </span>
      </div>

      {/* Main Content */}
      <div className="px-6 py-4 space-y-4">
        {/* Test Name and Category */}
        <div>
          <h3 className="text-lg font-bold text-gray-900 mb-1">{test.test_name}</h3>
          <p className="text-sm text-gray-600 font-medium">{test.category}</p>
        </div>

        {/* Test Explanation / Recommendation Reason */}
        <div>
          <p className="text-sm text-gray-700 leading-relaxed">{test.explanation}</p>
        </div>

        {/* Key Info Grid */}
        <div className="grid grid-cols-2 gap-3 py-2">
          {/* Price */}
          <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg p-4 border border-blue-200">
            <p className="text-xs font-bold text-blue-700 uppercase mb-1">OPN</p>
            <p className="text-2xl font-bold text-blue-600">₹{test.price_inr}</p>
          </div>

          {/* Time to Result */}
          {test.time_to_result_hours && (
            <div className="bg-gradient-to-br from-green-50 to-green-100 rounded-lg p-4 border border-green-200">
              <p className="text-xs font-bold text-green-700 uppercase mb-1">Results</p>
              <p className="text-2xl font-bold text-green-600">{test.time_to_result_hours}h</p>
            </div>
          )}
        </div>

        {/* AI-Generated Test Description */}
        {test.description && (
          <div className="bg-blue-50 rounded-lg p-4 border border-blue-200 space-y-2">
            <p className="text-xs font-bold text-blue-700 uppercase">About This Test</p>
            <p className="text-sm text-gray-700 leading-relaxed">{test.description}</p>
          </div>
        )}

        {/* Preparation Info */}
        <div className="bg-gray-50 rounded-lg p-4 border border-gray-200 space-y-2">
          {/* Fasting Required */}
          <div className="flex items-center gap-3">
            <span className="text-lg">☑️</span>
            <span className="text-sm text-gray-700">
              {test.fasting_required ? 'Fasting required (8-12 hours)' : 'No special preparation needed'}
            </span>
          </div>
          
          {/* Full Preparation Instructions */}
          {test.preparation_instructions && (
            <div className="text-xs text-gray-600 leading-relaxed pl-7">
              <p className="font-semibold mb-1">PREP</p>
              <p>{test.preparation_instructions}</p>
            </div>
          )}
        </div>
      </div>

      {/* Footer with CTA */}
      <div className="px-6 py-4 bg-gradient-to-r from-gray-50 to-gray-100 border-t border-gray-200">
        <button
          onClick={() => onBook(test.id)}
          disabled={isLoading}
          className="w-full bg-gradient-to-r from-teal-500 to-teal-600 hover:from-teal-600 hover:to-teal-700 disabled:from-gray-400 disabled:to-gray-500 text-white font-bold py-3 rounded-lg transition-all transform hover:shadow-lg active:scale-95 text-sm shadow-md disabled:shadow-none disabled:cursor-not-allowed flex items-center justify-center gap-2"
        >
          {isLoading ? '⏳ Booking…' : (
            <>
              <span>Book Test</span>
              <span>→</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};

export default TestRecommendationCard;
